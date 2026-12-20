using OpenTelemetry.Trace;
using AtlasPay.Observability.Tracing;
using AtlasPay.Web.Observability;
using AtlasPay.Observability;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using AtlasPay.WebApplication.Configuration;
using AtlasPay.WebApplication.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using OpenTelemetry.Exporter;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;


var builder = WebApplication.CreateBuilder(args);
builder.Logging.AddAtlasPayLogging();
builder.Services.AddHealthChecks();

builder.Services.AddOptions<AtlasPayOptions>()
    .Bind(builder.Configuration.GetRequiredSection(AtlasPayOptions.SectionName))
    .Validate(options =>
        Uri.TryCreate(options.Apis.IdentityBaseUrl, UriKind.Absolute, out _) &&
        Uri.TryCreate(options.Apis.FinanceBaseUrl, UriKind.Absolute, out _) &&
        Uri.TryCreate(options.Apis.NotificationBaseUrl, UriKind.Absolute, out _) &&
        Uri.TryCreate(options.Keycloak.Authority, UriKind.Absolute, out _) &&
        (string.IsNullOrWhiteSpace(options.Keycloak.MetadataAddress) ||
         Uri.TryCreate(options.Keycloak.MetadataAddress, UriKind.Absolute, out _)) &&
        Uri.TryCreate(options.Keycloak.TokenEndpoint, UriKind.Absolute, out _) &&
        !string.IsNullOrWhiteSpace(options.Keycloak.OnboardingClientSecret) &&
        options.Keycloak.Scopes.Split(' ', StringSplitOptions.RemoveEmptyEntries).Contains("openid") &&
        !string.IsNullOrWhiteSpace(options.Application.FinanceGatewayPath) &&
        !string.IsNullOrWhiteSpace(options.Application.NotificationGatewayPath),
        "AtlasPay configuration is incomplete. Check the 'AtlasPay' section: API base URLs, Keycloak URLs, the onboarding client secret, Keycloak:Scopes (must include 'openid', e.g. 'openid profile email'), and the Application gateway paths.")
    .ValidateOnStart();

var atlasPay = builder.Configuration
    .GetRequiredSection(AtlasPayOptions.SectionName)
    .Get<AtlasPayOptions>()!;

builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(atlasPay.Application.PublicOrigin)
        .AllowAnyHeader()
        .AllowAnyMethod()));

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.Authority = atlasPay.Keycloak.Authority;

        if (!string.IsNullOrWhiteSpace(atlasPay.Keycloak.MetadataAddress))
        {
            options.MetadataAddress = atlasPay.Keycloak.MetadataAddress;
        }

        options.RequireHttpsMetadata = false;
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = false,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = atlasPay.Keycloak.Authority,
            NameClaimType = "preferred_username"
        };
    });
builder.Services.AddAuthorization();
builder.Services.AddHttpClient();
builder.Services.AddSingleton<OnboardingTokenService>();
builder.Services.AddProblemDetails();

const string serviceName = "web";
var tracing = builder.Configuration.GetSection("Telemetry:Tracing");
var enabled = tracing.GetValue<bool>("Enabled");
var ratio = tracing.GetValue("SamplingRatio", 1.0);
var endpoint = tracing["Endpoint"];

// Exception events can contain database values, URLs and other private data.
builder.Configuration["OTEL_SPAN_EVENT_COUNT_LIMIT"] = "0";
var telemetry = builder.Services
    .AddOpenTelemetry()
    .ConfigureResource(resource =>
        resource.AddService(serviceName))
    .WithMetrics(metrics =>
    {
        metrics.AddAspNetCoreInstrumentation();
        // The built-in HttpClient duration histogram includes request counts and error.type.
        metrics.AddMeter("System.Net.Http");
        metrics.AddRuntimeInstrumentation();

        metrics.AddOtlpExporter(options =>
        {
            options.Protocol = OtlpExportProtocol.HttpProtobuf;

            options.Endpoint = new Uri(
                builder.Configuration["Telemetry:MetricsEndpoint"]!);
        });
    });

if (enabled)
{
    telemetry.WithTracing(traces => traces
        .AddAspNetCoreInstrumentation(options =>
        {
            options.Filter = context =>
                !context.Request.Path.StartsWithSegments("/health") &&
                !context.Request.Path.StartsWithSegments("/metrics") &&
                !context.Request.Path.StartsWithSegments("/openapi") &&
                (context.Request.Path.StartsWithSegments("/gateway") ||
                 context.Request.Path.StartsWithSegments("/api"));
        })
        .AddHttpClientInstrumentation()
        .AddProcessor(new TracePrivacyProcessor())
        .AddAtlasPayTracing(
            endpoint ?? throw new InvalidOperationException("Telemetry:Tracing:Endpoint is required."),
            ratio, OtlpExportProtocol.HttpProtobuf));
}

var app = builder.Build();

var destination = enabled ? new Uri(endpoint!) : null;
app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("Tracing").LogInformation(
    $"Tracing enabled={enabled} service={serviceName} sampler=ParentBased(TraceIdRatioBased({ratio})) " +
    $"protocol=http/protobuf destination={destination?.Host}:{destination?.Port}");

var loggerFactory = app.Services.GetRequiredService<ILoggerFactory>();
var apiLogger = loggerFactory.CreateLogger("AtlasPay.Web.Api");
var gatewayLogger = loggerFactory.CreateLogger("AtlasPay.Web.Gateway");

app.UseHealthChecks("/health");
app.UseExceptionHandler();
app.UseCors();
app.UseDefaultFiles();
app.UseStaticFiles();

var clientDist = Path.Combine(app.Environment.ContentRootPath, "ClientApp", "dist");
if (Directory.Exists(clientDist))
{
    var clientFiles = new PhysicalFileProvider(clientDist);
    app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = clientFiles });
    app.UseStaticFiles(new StaticFileOptions { FileProvider = clientFiles });
}
else
{
    app.Logger.LogDebug("Serving static assets from wwwroot.");
}

app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/api/config", (IOptions<AtlasPayOptions> options) =>
{
    var value = options.Value;
    return Results.Ok(new
    {
        applicationName = value.Application.Name,
        authority = value.Keycloak.Authority,
        clientId = value.Keycloak.WebClientId,
        scope = value.Keycloak.Scopes,
        redirectUrl = value.Application.RedirectUrl,
        silentRedirectUrl = value.Application.SilentRedirectUrl,
        postLogoutRedirectUrl = value.Application.PostLogoutRedirectUrl,
        financeApiUrl = value.Application.FinanceGatewayPath,
        notificationApiUrl = value.Application.NotificationGatewayPath
    });
});

app.MapPost("/api/registration", async (
    RegistrationRequest request,
    OnboardingTokenService tokens,
    IHttpClientFactory clients,
    IOptions<AtlasPayOptions> options,
    CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.FirstName) ||
        string.IsNullOrWhiteSpace(request.LastName) ||
        string.IsNullOrWhiteSpace(request.Email))
    {
        apiLogger.LogWarning("Registration rejected: first name, last name, or email was missing.");
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["registration"] = ["First name, last name, and email are required."]
        });
    }

    var token = await tokens.GetTokenAsync(ct);
    var client = clients.CreateClient();
    client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
    var customerId = Guid.NewGuid();

    using var registerResponse = await client.PostAsJsonAsync(
        $"{options.Value.Apis.IdentityBaseUrl.TrimEnd('/')}/api/users",
        new
        {
            RequestId = Guid.NewGuid(),
            CustomerId = customerId,
            Email = request.Email.Trim(),
            FirstName = request.FirstName.Trim(),
            LastName = request.LastName.Trim()
        }, ct);

    if (!registerResponse.IsSuccessStatusCode)
        return await ToUpstreamProblem(registerResponse, "Registration failed", apiLogger, ct);

    var userId = await registerResponse.Content.ReadFromJsonAsync<Guid>(cancellationToken: ct);
    using var activationResponse = await client.PostAsync(
        $"{options.Value.Apis.IdentityBaseUrl.TrimEnd('/')}/api/users/by-customer/{customerId}/activation-email",
        null, ct);

    if (!activationResponse.IsSuccessStatusCode)
        return await ToUpstreamProblem(activationResponse, "The user was created, but the activation email could not be sent", apiLogger, ct);

    apiLogger.LogInformation("Registration completed.");
    return Results.Ok(new RegistrationResponse(userId, customerId, request.Email.Trim()));
});

app.MapGet("/api/profile", async (
    ClaimsPrincipal user,
    OnboardingTokenService tokens,
    IHttpClientFactory clients,
    IOptions<AtlasPayOptions> options,
    CancellationToken ct) =>
{
    var customerId = user.FindFirstValue("customer_id");
    if (!Guid.TryParse(customerId, out var parsedCustomerId))
    {
        apiLogger.LogWarning("Profile request rejected because the customer claim is missing or invalid.");
        return Results.Problem(statusCode: 403, title: "The access token has no valid customer_id claim.");
    }

    var client = clients.CreateClient();
    client.DefaultRequestHeaders.Authorization =
        new AuthenticationHeaderValue("Bearer", await tokens.GetTokenAsync(ct));

    using var response = await client.GetAsync(
        $"{options.Value.Apis.IdentityBaseUrl.TrimEnd('/')}/api/users/by-customer/{parsedCustomerId}", ct);
    if (!response.IsSuccessStatusCode)
        return await ToUpstreamProblem(response, "Could not load the AtlasPay user profile", apiLogger, ct);

    var body = await response.Content.ReadAsStringAsync(ct);
    return Results.Text(body, "application/json");
}).RequireAuthorization();

app.MapMethods("/gateway/finance/{**path}", ["GET", "POST", "PUT", "PATCH", "DELETE"],
    (HttpContext context, string? path, IHttpClientFactory clients, IOptions<AtlasPayOptions> options, CancellationToken ct) =>
        Proxy(context, clients, options.Value.Apis.FinanceBaseUrl, path, gatewayLogger, ct));

app.MapMethods("/gateway/notification/{**path}", ["GET", "POST", "PUT", "PATCH", "DELETE"],
    (HttpContext context, string? path, IHttpClientFactory clients, IOptions<AtlasPayOptions> options, CancellationToken ct) =>
        Proxy(context, clients, options.Value.Apis.NotificationBaseUrl, path, gatewayLogger, ct));

if (Directory.Exists(clientDist))
{
    app.MapFallback(() => Results.File(Path.Combine(clientDist, "index.html"), "text/html"));
}
else
{
    app.MapFallbackToFile("index.html");
}

app.Run();

static async Task<IResult> Proxy(
    HttpContext context,
    IHttpClientFactory clients,
    string baseUrl,
    string? path,
    ILogger logger,
    CancellationToken ct)
{
    var target = $"{baseUrl.TrimEnd('/')}/{path}{context.Request.QueryString}";
    using var request = new HttpRequestMessage(new HttpMethod(context.Request.Method), target);

    if (context.Request.Headers.Authorization.Count > 0)
        request.Headers.TryAddWithoutValidation("Authorization", context.Request.Headers.Authorization.ToString());

    if (context.Features.Get<IHttpRequestBodyDetectionFeature>()?.CanHaveBody == true)
    {
        request.Content = new StreamContent(context.Request.Body);
        if (!string.IsNullOrWhiteSpace(context.Request.ContentType))
            request.Content.Headers.ContentType = MediaTypeHeaderValue.Parse(context.Request.ContentType);
    }

    try
    {
        using var client = clients.CreateClient();
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
        var status = (int)response.StatusCode;
        if (!response.IsSuccessStatusCode)
            logger.Log(status >= 500 ? LogLevel.Error : LogLevel.Warning,
                "Gateway received HTTP {StatusCode} from upstream.", status);

        context.Response.StatusCode = status;
        // Kestrel rejects even a zero-byte write for bodyless responses.
        if (HttpMethods.IsHead(context.Request.Method) || status is < 200 or 204 or 205 or 304)
            return Results.Empty;

        // Each transport owns its framing. Only copy the representation type.
        context.Response.ContentType = response.Content.Headers.ContentType?.ToString() ?? "application/json";
        await response.Content.CopyToAsync(context.Response.Body, ct);
        return Results.Empty;
    }
    catch (Exception error) when (error is HttpRequestException or IOException or OperationCanceledException)
    {
        if (ct.IsCancellationRequested)
        {
            context.Abort();
            return Results.Empty;
        }

        logger.LogError(error, "Gateway transfer failed.");
        if (context.Response.HasStarted)
        {
            context.Abort();
            return Results.Empty;
        }

        context.Response.Clear();
        return error is OperationCanceledException
            ? Results.Problem(statusCode: 504, title: "The upstream service timed out.")
            : Results.Problem(statusCode: 502, title: "The upstream service is unreachable.");
    }
}

static async Task<IResult> ToUpstreamProblem(
    HttpResponseMessage response,
    string title,
    ILogger logger,
    CancellationToken ct)
{
    var detail = await response.Content.ReadAsStringAsync(ct);
    logger.Log((int)response.StatusCode >= 500 ? LogLevel.Error : LogLevel.Warning,
        "Upstream operation failed with HTTP {StatusCode}.", (int)response.StatusCode);
    return Results.Problem(
        statusCode: (int)response.StatusCode,
        title: title,
        detail: string.IsNullOrWhiteSpace(detail) ? response.ReasonPhrase : detail);
}

public sealed record RegistrationRequest(string FirstName, string LastName, string Email);
public sealed record RegistrationResponse(Guid UserId, Guid CustomerId, string Email);

using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using AtlasPay.WebApplication.Configuration;
using AtlasPay.WebApplication.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using OpenTelemetry.Exporter;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;


var builder = WebApplication.CreateBuilder(args);
builder.Services.AddHealthChecks();
builder.Logging.ClearProviders();
builder.Logging.AddConsole();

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
        options.Events = new JwtBearerEvents
        {
            OnAuthenticationFailed = context =>
            {
                context.HttpContext.RequestServices
                    .GetRequiredService<ILoggerFactory>()
                    .CreateLogger("AtlasPay.Web.Authentication")
                    .LogError(context.Exception,
                        "JWT authentication failed for {Method} {Path}: {Reason}",
                        context.Request.Method, context.Request.Path, context.Exception.Message);
                return Task.CompletedTask;
            },
            OnChallenge = context =>
            {
                context.HttpContext.RequestServices
                    .GetRequiredService<ILoggerFactory>()
                    .CreateLogger("AtlasPay.Web.Authentication")
                    .LogWarning(
                        "JWT challenge issued for {Method} {Path}. Error={Error}; Description={Description}",
                        context.Request.Method, context.Request.Path,
                        context.Error ?? "(none)", context.ErrorDescription ?? "(none)");
                return Task.CompletedTask;
            },
            OnTokenValidated = context =>
            {
                context.HttpContext.RequestServices
                    .GetRequiredService<ILoggerFactory>()
                    .CreateLogger("AtlasPay.Web.Authentication")
                    .LogInformation(
                        "JWT validated for {Method} {Path}. Subject={Subject}",
                        context.Request.Method, context.Request.Path,
                        context.Principal?.FindFirstValue("sub") ?? "(unknown)");
                return Task.CompletedTask;
            }
        };
    });
builder.Services.AddAuthorization();
builder.Services.AddHttpClient();
builder.Services.AddSingleton<OnboardingTokenService>();
builder.Services.AddProblemDetails();

builder.Services
    .AddOpenTelemetry()
    .ConfigureResource(resource =>
        resource.AddService("atlaspay-web"))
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

var app = builder.Build();

var loggerFactory = app.Services.GetRequiredService<ILoggerFactory>();
var apiLogger = loggerFactory.CreateLogger("AtlasPay.Web.Api");
var gatewayLogger = loggerFactory.CreateLogger("AtlasPay.Web.Gateway");
var spaLogger = loggerFactory.CreateLogger("AtlasPay.Web.Spa");

app.Logger.LogInformation(
    "AtlasPay Web starting. Environment={Environment}; IdentityApi={IdentityApi}; FinanceApi={FinanceApi}; NotificationApi={NotificationApi}",
    app.Environment.EnvironmentName,
    atlasPay.Apis.IdentityBaseUrl, atlasPay.Apis.FinanceBaseUrl, atlasPay.Apis.NotificationBaseUrl);
app.Logger.LogInformation(
    "Keycloak configuration. Authority={Authority}; MetadataAddress={MetadataAddress}; TokenEndpoint={TokenEndpoint}; WebClientId={WebClientId}; OnboardingClientId={OnboardingClientId}; Scopes={Scopes}",
    atlasPay.Keycloak.Authority, atlasPay.Keycloak.MetadataAddress ?? "(authority discovery)",
    atlasPay.Keycloak.TokenEndpoint, atlasPay.Keycloak.WebClientId,
    atlasPay.Keycloak.OnboardingClientId, atlasPay.Keycloak.Scopes);
app.Logger.LogInformation(
    "Application configuration. PublicOrigin={PublicOrigin}; RedirectUrl={RedirectUrl}; SilentRedirectUrl={SilentRedirectUrl}; PostLogoutRedirectUrl={PostLogoutRedirectUrl}",
    atlasPay.Application.PublicOrigin, atlasPay.Application.RedirectUrl,
    atlasPay.Application.SilentRedirectUrl, atlasPay.Application.PostLogoutRedirectUrl);

app.UseHealthChecks("/health");
app.UseExceptionHandler();
app.UseCors();
app.UseDefaultFiles();
app.UseStaticFiles();

var clientDist = Path.Combine(app.Environment.ContentRootPath, "ClientApp", "dist");
if (Directory.Exists(clientDist))
{
    app.Logger.LogInformation("Serving the SPA from {ClientDist}.", clientDist);
    var clientFiles = new PhysicalFileProvider(clientDist);
    app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = clientFiles });
    app.UseStaticFiles(new StaticFileOptions { FileProvider = clientFiles });
}
else
{
    app.Logger.LogWarning(
        "SPA bundle not found at {ClientDist}; falling back to wwwroot. The UI may be missing on this deployment.",
        clientDist);
}

app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/api/config", (HttpContext context, IOptions<AtlasPayOptions> options) =>
{
    var value = options.Value;
    apiLogger.LogInformation(
        "Serving /api/config to {RemoteIp}. Authority={Authority}; ClientId={ClientId}; RedirectUrl={RedirectUrl}",
        context.Connection.RemoteIpAddress, value.Keycloak.Authority,
        value.Keycloak.WebClientId, value.Application.RedirectUrl);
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

    apiLogger.LogInformation("Registration started for {Email}.", request.Email.Trim());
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
    apiLogger.LogInformation(
        "Identity user {UserId} created for customer {CustomerId}; requesting activation email.",
        userId, customerId);
    using var activationResponse = await client.PostAsync(
        $"{options.Value.Apis.IdentityBaseUrl.TrimEnd('/')}/api/users/by-customer/{customerId}/activation-email",
        null, ct);

    if (!activationResponse.IsSuccessStatusCode)
        return await ToUpstreamProblem(activationResponse, "The user was created, but the activation email could not be sent", apiLogger, ct);

    apiLogger.LogInformation("Registration completed for customer {CustomerId}.", customerId);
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
        apiLogger.LogWarning(
            "/api/profile rejected: the access token for {Subject} has no valid customer_id claim (value: {CustomerId}).",
            user.FindFirstValue("sub") ?? "(unknown)", customerId ?? "(missing)");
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
    app.MapFallback((HttpContext context) =>
    {
        spaLogger.LogInformation("SPA fallback served index.html for {Method} {Path}.", context.Request.Method, context.Request.Path);
        return Results.File(Path.Combine(clientDist, "index.html"), "text/html");
    });
}
else
{
    app.MapFallbackToFile("index.html");
}

app.Logger.LogInformation("AtlasPay Web started and is accepting requests.");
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
    logger.LogInformation("Gateway forwarding {Method} {Path} -> {Target}.", context.Request.Method, context.Request.Path, target);
    using var request = new HttpRequestMessage(new HttpMethod(context.Request.Method), target);

    if (context.Request.Headers.Authorization.Count > 0)
        request.Headers.TryAddWithoutValidation("Authorization", context.Request.Headers.Authorization.ToString());

    if (context.Request.ContentLength > 0 || context.Request.Headers.ContainsKey("Transfer-Encoding"))
    {
        request.Content = new StreamContent(context.Request.Body);
        if (!string.IsNullOrWhiteSpace(context.Request.ContentType))
            request.Content.Headers.ContentType = MediaTypeHeaderValue.Parse(context.Request.ContentType);
    }

    HttpResponseMessage response;
    try
    {
        response = await clients.CreateClient().SendAsync(
            request, HttpCompletionOption.ResponseHeadersRead, ct);
    }
    catch (HttpRequestException exception)
    {
        logger.LogError(exception,
            "Gateway could not reach the upstream service at {Target}: {Reason}", target, exception.Message);
        return Results.Problem(statusCode: 502, title: "The upstream service is unreachable.", detail: exception.Message);
    }

    using (response)
    {
        if (!response.IsSuccessStatusCode)
            logger.LogWarning(
                "Gateway received HTTP {StatusCode} from {Target} for {Method} {Path}.",
                (int)response.StatusCode, target, context.Request.Method, context.Request.Path);

        var bytes = await response.Content.ReadAsByteArrayAsync(ct);
        var contentType = response.Content.Headers.ContentType?.ToString() ?? "application/json";
        context.Response.StatusCode = (int)response.StatusCode;
        context.Response.ContentType = contentType;
        await context.Response.Body.WriteAsync(bytes, ct);
        return Results.Empty;
    }
}

static async Task<IResult> ToUpstreamProblem(
    HttpResponseMessage response,
    string title,
    ILogger logger,
    CancellationToken ct)
{
    var detail = await response.Content.ReadAsStringAsync(ct);
    logger.LogError(
        "Upstream call to {Url} failed with HTTP {StatusCode}. Title={Title}; Detail={Detail}",
        response.RequestMessage?.RequestUri, (int)response.StatusCode, title,
        string.IsNullOrWhiteSpace(detail) ? response.ReasonPhrase : detail);
    return Results.Problem(
        statusCode: (int)response.StatusCode,
        title: title,
        detail: string.IsNullOrWhiteSpace(detail) ? response.ReasonPhrase : detail);
}

public sealed record RegistrationRequest(string FirstName, string LastName, string Email);
public sealed record RegistrationResponse(Guid UserId, Guid CustomerId, string Email);

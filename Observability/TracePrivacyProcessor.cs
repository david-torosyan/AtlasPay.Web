using System.Diagnostics;
using OpenTelemetry;

namespace AtlasPay.Web.Observability;

public sealed class TracePrivacyProcessor : BaseProcessor<Activity>
{
    public override void OnEnd(Activity activity)
    {
        // The OTLP event limit removes immutable exception payloads. Keep the span and its outcome.
        if (activity.Events.Any(e => e.Name == "exception"))
            activity.SetStatus(ActivityStatusCode.Error);
        else
            activity.SetStatus(activity.Status); // Clear free-form status descriptions.

        activity.TraceStateString = null;
        if (activity.Source.Name == "Npgsql")
            activity.DisplayName = "PostgreSQL";
        else if (activity.Kind == ActivityKind.Server)
            activity.DisplayName = activity.GetTagItem("http.route") as string ?? "HTTP request";
        else if (activity.Kind == ActivityKind.Client)
            activity.DisplayName = "HTTP request";

        foreach (var tag in activity.TagObjects.ToArray())
        {
            if (tag.Key is not ("http.request.method" or "http.route" or
                "http.response.status_code" or "network.protocol.version" or
                "db.system.name" or "db.system" or "messaging.system" or
                "messaging.operation.type" or "atlaspay.outcome" or "atlaspay.attempt" or
                "atlaspay.retry" or "atlaspay.source"))
                activity.SetTag(tag.Key, null);
        }
    }
}

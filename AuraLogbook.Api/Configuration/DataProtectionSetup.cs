using Microsoft.AspNetCore.DataProtection;

namespace AuraLogbook.Api.Configuration;

/// <summary>
/// Registers ASP.NET Core Data Protection so protected values stored in the
/// database (Spotify tokens and PKCE verifiers) stay readable across API
/// restarts and deploys (#512).
/// </summary>
public static class DataProtectionSetup
{
    /// <summary>Configuration key naming the directory that holds the key ring.</summary>
    public const string KeysPathKey = "DataProtection:KeysPath";

    /// <summary>
    /// Stable application name shared by every release, so a new release
    /// directory reads keys written by the previous one.
    /// </summary>
    public const string ApplicationName = "AuraLogbook";

    /// <summary>
    /// Adds Data Protection. When <c>DataProtection:KeysPath</c> is set, keys are
    /// persisted as XML files in that directory (created if missing) and the
    /// application name is fixed to <see cref="ApplicationName"/>; when it is
    /// unset, the framework default applies (the user profile in local
    /// development, an in-memory ring for a service user without a profile).
    /// </summary>
    /// <param name="services">The application service collection.</param>
    /// <param name="configuration">Configuration providers, including <c>DataProtection__KeysPath</c>.</param>
    /// <returns>The Data Protection builder for further configuration.</returns>
    public static IDataProtectionBuilder AddAuraDataProtection(this IServiceCollection services, IConfiguration configuration)
    {
        var builder = services.AddDataProtection();
        var keysPath = configuration[KeysPathKey];
        if (string.IsNullOrWhiteSpace(keysPath))
            return builder;

        // The service may write only under /var/lib/aura-<env>; bootstrap-host.sh
        // pre-creates this directory as aura:aura 0700, and backups archive it.
        return builder
            .PersistKeysToFileSystem(new DirectoryInfo(keysPath))
            .SetApplicationName(ApplicationName);
    }
}

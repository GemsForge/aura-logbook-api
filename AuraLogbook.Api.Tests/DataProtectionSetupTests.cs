using AuraLogbook.Api.Configuration;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace AuraLogbook.Api.Tests;

/// <summary>Covers both branches of <see cref="DataProtectionSetup.AddAuraDataProtection"/> (#512).</summary>
public sealed class DataProtectionSetupTests : IDisposable
{
    private readonly string _keysPath = Path.Combine(Path.GetTempPath(), $"aura-dp-{Guid.NewGuid():N}");

    [Fact]
    public void ConfiguredKeysPathPersistsKeysAndSurvivesNewProvider()
    {
        const string secret = "spotify-refresh-token";
        string protectedValue;
        using (var first = BuildProvider(_keysPath))
            protectedValue = first.GetRequiredService<IDataProtectionProvider>().CreateProtector("Spotify").Protect(secret);

        Assert.NotEmpty(Directory.GetFiles(_keysPath, "key-*.xml"));

        // A fresh container stands in for an API restart or a new release.
        using var second = BuildProvider(_keysPath);
        var restored = second.GetRequiredService<IDataProtectionProvider>().CreateProtector("Spotify").Unprotect(protectedValue);

        Assert.Equal(secret, restored);
    }

    [Fact]
    public void ConfiguredKeysPathFixesApplicationName()
    {
        using var provider = BuildProvider(_keysPath);
        var options = provider.GetRequiredService<Microsoft.Extensions.Options.IOptions<DataProtectionOptions>>().Value;

        Assert.Equal(DataProtectionSetup.ApplicationName, options.ApplicationDiscriminator);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void UnsetKeysPathKeepsFrameworkDefault(string? keysPath)
    {
        using var provider = BuildProvider(keysPath);
        var protector = provider.GetRequiredService<IDataProtectionProvider>().CreateProtector("Spotify");

        Assert.Equal("value", protector.Unprotect(protector.Protect("value")));
        Assert.False(Directory.Exists(_keysPath));
    }

    private static ServiceProvider BuildProvider(string? keysPath)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { [DataProtectionSetup.KeysPathKey] = keysPath })
            .Build();
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddAuraDataProtection(configuration);
        return services.BuildServiceProvider();
    }

    /// <summary>Removes the temporary key directory created by a test.</summary>
    public void Dispose()
    {
        if (Directory.Exists(_keysPath))
            Directory.Delete(_keysPath, recursive: true);
    }
}

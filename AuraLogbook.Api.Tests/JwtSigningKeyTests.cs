using AuraLogbook.Api.Services.Helpers;
using Microsoft.Extensions.Configuration;

namespace AuraLogbook.Api.Tests;

/// <summary>
/// Guards the startup check in <see cref="JwtSigningKey.Require"/>: the JWT signing key comes only
/// from secrets, must be at least <see cref="JwtSigningKey.MinimumBytes"/> bytes for HMAC-SHA256,
/// and error messages name the setting without echoing the secret value.
/// </summary>
public sealed class JwtSigningKeyTests
{
    /// <summary>Builds configuration holding only <c>Jwt:Key</c> (null means the setting is absent).</summary>
    private static IConfiguration Config(string? key) =>
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Jwt:Key"] = key }).Build();

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void MissingKey_ThrowsNamingTheSetting(string? key) =>
        Assert.Contains("Jwt:Key is not configured", Assert.Throws<InvalidOperationException>(() => JwtSigningKey.Require(Config(key))).Message);

    [Fact]
    public void ShortKey_ThrowsWithoutEchoingTheValue()
    {
        var ex = Assert.Throws<InvalidOperationException>(() => JwtSigningKey.Require(Config("too-short-secret")));
        Assert.DoesNotContain("too-short-secret", ex.Message);
    }

    [Fact]
    public void KeyAtMinimumLength_ReturnsBytes() =>
        Assert.Equal(JwtSigningKey.MinimumBytes, JwtSigningKey.Require(Config(new string('k', JwtSigningKey.MinimumBytes))).Length);

    [Fact]
    public void LongEnoughKey_ReturnsBytes() =>
        Assert.Equal(40, JwtSigningKey.Require(Config(new string('k', 40))).Length);
}

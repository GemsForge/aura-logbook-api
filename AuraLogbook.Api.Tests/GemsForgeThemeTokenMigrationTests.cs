namespace AuraLogbook.Api.Tests;

/// <summary>Moves seeded theme values to the GemsForge UI library without touching customized tokens.</summary>
public sealed class GemsForgeThemeTokenMigrationTests
{
    private const string MigrationName = "037_adopt_gemsforge_ui_theme_tokens.sql";

    private static string Value(Microsoft.Data.Sqlite.SqliteConnection connection, string key) =>
        (string)MigrationTestDatabase.Scalar(connection, $"SELECT TokenValue FROM ThemeTokens WHERE TokenKey='{key}'")!;

    private static string MigrationSql() => File.ReadAllText(Path.Combine(
        AppContext.BaseDirectory, "..", "..", "..", "..", "AuraLogbook.Api", "Data", "Database", "Migrations", MigrationName));

    /// <summary>A fresh database ends with library values, and hues without a library equivalent keep theirs.</summary>
    [Fact]
    public void Seeded_values_move_to_the_library()
    {
        using var connection = MigrationTestDatabase.OpenAll();
        Assert.Equal("#FBF6EC", Value(connection, "color.canvas"));
        Assert.Equal("#4C3451", Value(connection, "color.focus"));
        Assert.Equal("'Avenir Next', Avenir, Figtree, 'Segoe UI', system-ui, sans-serif", Value(connection, "font.body"));
        Assert.Equal("'Cormorant Garamond', Georgia, serif", Value(connection, "font.display"));
        Assert.Equal("6px", Value(connection, "radius.control"));
        Assert.Equal("#C87961", Value(connection, "color.terracotta"));
        Assert.Equal(23L, MigrationTestDatabase.Scalar(connection, "SELECT COUNT(*) FROM ThemeTokens"));
    }

    /// <summary>Customized tokens survive, and running the script again changes nothing.</summary>
    [Fact]
    public void Customized_values_survive_and_reapplication_changes_nothing()
    {
        using var connection = MigrationTestDatabase.OpenAll();
        MigrationTestDatabase.Execute(connection,
            "UPDATE ThemeTokens SET TokenValue='#123456' WHERE TokenKey='color.canvas'; UPDATE ThemeTokens SET TokenValue='#D9CEC0' WHERE TokenKey='color.line';");
        MigrationTestDatabase.Execute(connection, MigrationSql());
        Assert.Equal("#123456", Value(connection, "color.canvas"));
        Assert.Equal("#CFC1AF", Value(connection, "color.line"));

        const string snapshot = "SELECT group_concat(TokenKey || '=' || TokenValue || '=' || IsActive, '|') FROM (SELECT * FROM ThemeTokens ORDER BY TokenKey)";
        var before = MigrationTestDatabase.Scalar(connection, snapshot);
        MigrationTestDatabase.Execute(connection, MigrationSql());
        Assert.Equal(before, MigrationTestDatabase.Scalar(connection, snapshot));
    }
}

namespace AuraLogbook.Api.Services.Astrology;

/// <summary>Serializes FreeAstroAPI requests across transient service instances to honor free-tier pacing.</summary>
/// <param name="clock">Supplies both the current time and the delay timer, so tests can control pacing without real waits (#596).</param>
public sealed class FreeAstroApiRequestPacer(TimeProvider clock)
{
    private static readonly TimeSpan MinimumInterval = TimeSpan.FromSeconds(1);
    private readonly TimeProvider _clock = clock;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private DateTimeOffset _nextRequestAt;

    /// <summary>Waits a full interval after the previous response so variable network latency cannot bunch provider arrivals.</summary>
    public async Task<IAsyncDisposable> EnterAsync(CancellationToken cancellationToken)
    {
        await _gate.WaitAsync(cancellationToken);
        try
        {
            var wait = _nextRequestAt - _clock.GetUtcNow();
            if (wait > TimeSpan.Zero)
                await Task.Delay(wait, _clock, cancellationToken);

            return new Lease(this);
        }
        catch
        {
            _gate.Release();
            throw;
        }
    }

    private sealed class Lease(FreeAstroApiRequestPacer owner) : IAsyncDisposable
    {
        private FreeAstroApiRequestPacer? _owner = owner;

        public ValueTask DisposeAsync()
        {
            var owner = Interlocked.Exchange(ref _owner, null);
            if (owner is not null)
            {
                owner._nextRequestAt = owner._clock.GetUtcNow() + MinimumInterval;
                owner._gate.Release();
            }
            return ValueTask.CompletedTask;
        }
    }
}

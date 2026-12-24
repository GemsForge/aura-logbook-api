namespace AuraLogbook.Api.Tests;

/// <summary>
/// A clock that moves only through <see cref="Advance"/>, including for <c>Task.Delay</c>. Due timers fire on the
/// thread that advances the clock. Supports one-shot timers only, and is meant for one test thread at a time.
/// </summary>
internal sealed class ManualTimeProvider : TimeProvider
{
    private readonly List<ManualTimer> _pending = [];
    private DateTimeOffset _now = new(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);

    /// <summary>Time left on each timer that has not fired or been cancelled.</summary>
    public IReadOnlyList<TimeSpan> PendingDelays => _pending.Select(timer => timer.DueAt - _now).ToList();

    public override DateTimeOffset GetUtcNow() => _now;

    /// <summary>Moves the clock forward, then fires every timer that is due, earliest first.</summary>
    public void Advance(TimeSpan by)
    {
        _now += by;
        foreach (var timer in _pending.Where(timer => timer.DueAt <= _now).OrderBy(timer => timer.DueAt).ToList())
            if (_pending.Remove(timer))
                timer.Fire();
    }

    public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
    {
        var timer = new ManualTimer(this, callback, state);
        timer.Change(dueTime, period);
        return timer;
    }

    private sealed class ManualTimer(ManualTimeProvider clock, TimerCallback callback, object? state) : ITimer
    {
        public DateTimeOffset DueAt { get; private set; }

        public void Fire() => callback(state);

        public bool Change(TimeSpan dueTime, TimeSpan period)
        {
            if (period != Timeout.InfiniteTimeSpan)
                throw new NotSupportedException("Only one-shot timers are supported.");
            clock._pending.Remove(this);
            if (dueTime != Timeout.InfiniteTimeSpan)
            {
                DueAt = clock._now + dueTime;
                clock._pending.Add(this);
            }
            return true;
        }

        public void Dispose() => clock._pending.Remove(this);

        public ValueTask DisposeAsync()
        {
            Dispose();
            return ValueTask.CompletedTask;
        }
    }
}

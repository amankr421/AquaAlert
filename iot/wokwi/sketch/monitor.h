#pragma once

#include <stdint.h>
#include <stddef.h>

enum class Mode : uint8_t { Demo, Normal, Critical };
enum class Quality : uint8_t { Normal, Attention, Critical };
enum class Reason : uint8_t { Scheduled, Transition, Manual };

constexpr size_t sensorCount = 6;
constexpr uint16_t adcMax = 4095;

struct Interval {
  uint32_t sampleMs;
  uint32_t reportMs;
};

constexpr Interval defaultInterval(Mode mode) {
  return mode == Mode::Demo ? Interval{5000, 5000}
      : mode == Mode::Normal ? Interval{300000, 3600000}
      : Interval{60000, 300000};
}

inline const char* modeName(Mode mode) {
  switch (mode) {
    case Mode::Normal: return "normal";
    case Mode::Critical: return "critical";
    default: return "demo";
  }
}

inline const char* reasonName(Reason reason) {
  switch (reason) {
    case Reason::Manual: return "manual";
    case Reason::Transition: return "transition";
    default: return "scheduled";
  }
}

struct Range { float min; float max; };
constexpr Range sensorRange[sensorCount] = {{0,14},{0,20},{0,50},{0,2000},{0,3000},{0,16}};
static const char* const fieldName[sensorCount] = {"ph","turbidity","temp","tds","conductivity","do"};
constexpr Range attentionRange[sensorCount] = {{6.5,8.5},{-1,5},{-1,101},{-1,500},{-1,1500},{5,17}};
constexpr Range criticalRange[sensorCount] = {{6,9},{-1,5},{-1,101},{-1,1000},{-1,3001},{3,17}};
constexpr float hysteresis[sensorCount] = {0.1f,0.2f,0,15,20,0.15f};

struct Values { float sensor[sensorCount]; };

inline float mapADC(size_t channel, uint16_t raw) {
  const Range range = sensorRange[channel];
  const float fraction = static_cast<float>(raw > adcMax ? adcMax : raw) / adcMax;
  return range.min + (range.max - range.min) * fraction;
}

inline bool crossed(const Values& values, const Range* ranges, bool hold) {
  for (size_t i = 0; i < sensorCount; ++i) {
    const float margin = hold ? hysteresis[i] : 0;
    if (values.sensor[i] < ranges[i].min + margin || values.sensor[i] > ranges[i].max - margin) return true;
  }
  return false;
}

inline Quality classify(const Values& values, Quality previous) {
  if (crossed(values, criticalRange, previous == Quality::Critical)) return Quality::Critical;
  if (crossed(values, attentionRange, previous != Quality::Normal)) return Quality::Attention;
  return Quality::Normal;
}

inline bool elapsed(uint32_t now, uint32_t earlier, uint32_t interval) {
  return static_cast<uint32_t>(now - earlier) >= interval;
}

struct QualityTracker {
  Quality stable = Quality::Normal;
  Quality candidate = Quality::Normal;
  bool initialized = false;
  bool pending = false;

  bool observe(Quality current) {
    if (!initialized) {
      initialized = true;
      stable = current;
      return current != Quality::Normal;
    }
    if (current == stable) {
      pending = false;
      return false;
    }
    if (pending && candidate == current) {
      stable = current;
      pending = false;
      return true;
    }
    candidate = current;
    pending = true;
    return false;
  }
};

struct ButtonDebounce {
  bool raw = false;
  bool pressed = false;
  uint32_t changedAt = 0;

  bool update(bool value, uint32_t now) {
    if (value != raw) {
      raw = value;
      changedAt = now;
    }
    if (raw == pressed || !elapsed(now, changedAt, 35)) return false;
    pressed = raw;
    return pressed;
  }
};

struct Backoff {
  uint32_t started = 0;
  uint32_t waitMs = 0;

  bool ready(uint32_t now) const { return elapsed(now, started, waitMs); }
  void reset() { waitMs = 0; }
  void failed(uint32_t now) {
    started = now;
    waitMs = waitMs == 0 ? 1000 : (waitMs < 16000 ? waitMs * 2 : 30000);
  }
};

struct Packet {
  uint32_t sequence;
  uint32_t sampleTick;
  uint64_t measuredEpochMs;
  Mode mode;
  Reason reason;
  Values values;
};

template <size_t Capacity>
struct OfflineBuffer {
  Packet entries[Capacity];
  size_t head = 0;
  size_t size = 0;

  // Drop the oldest buffered sample to retain the most recent conditions.
  bool push(const Packet& packet) {
    const bool dropped = size == Capacity;
    if (dropped) {
      head = (head + 1) % Capacity;
      --size;
    }
    entries[(head + size++) % Capacity] = packet;
    return dropped;
  }

  Packet* front() { return size ? &entries[head] : nullptr; }

  bool remove(uint32_t sequence) {
    if (!size || entries[head].sequence != sequence) return false;
    head = (head + 1) % Capacity;
    --size;
    return true;
  }
};

#include "../sketch/monitor.h"
#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <initializer_list>

int main() {
  constexpr float maxima[] = {14, 20, 50, 2000, 3000, 16};
  for (size_t channel = 0; channel < sensorCount; ++channel) {
    assert(mapADC(channel, 0) == 0);
    assert(mapADC(channel, 4095) == maxima[channel]);
    assert(fabs(mapADC(channel, 2048) - maxima[channel] / 2) < 0.5);
  }

  const Interval demo = defaultInterval(Mode::Demo);
  const Interval normal = defaultInterval(Mode::Normal);
  const Interval critical = defaultInterval(Mode::Critical);
  assert(demo.sampleMs == 5000 && demo.reportMs == 5000);
  assert(normal.sampleMs == 300000 && normal.reportMs == 3600000);
  assert(critical.sampleMs == 60000 && critical.reportMs == 300000);
  const Interval shortened{2000, 6000};
  for (Mode mode : {Mode::Normal, Mode::Critical}) {
    const uint32_t firstTick = 0xfffffff0;
    assert(!elapsed(firstTick + 1999, firstTick, shortened.sampleMs));
    assert(elapsed(firstTick + 2000, firstTick, shortened.sampleMs));
    assert(!elapsed(firstTick + 5999, firstTick, shortened.reportMs));
    assert(elapsed(firstTick + 6000, firstTick, shortened.reportMs));
    assert(defaultInterval(mode).reportMs > shortened.reportMs);
  }

  const Values good{{7.4f, 0.4f, 22, 200, 400, 8}};
  Values abnormal = good;
  abnormal.sensor[0] = 6.4f;
  assert(classify(abnormal, Quality::Normal) == Quality::Attention);
  QualityTracker tracker;
  assert(!tracker.observe(classify(good, tracker.stable)));
  assert(!tracker.observe(classify(abnormal, tracker.stable)) && tracker.pending);
  assert(tracker.observe(classify(abnormal, tracker.stable)) && tracker.stable == Quality::Attention);
  abnormal.sensor[0] = 6.55f;
  assert(!tracker.observe(classify(abnormal, tracker.stable)) && !tracker.pending);
  abnormal.sensor[1] = 12;
  assert(!tracker.observe(classify(abnormal, tracker.stable)));
  assert(tracker.observe(classify(abnormal, tracker.stable)) && tracker.stable == Quality::Critical);
  assert(!tracker.observe(classify(good, tracker.stable)));
  assert(tracker.observe(classify(good, tracker.stable)) && tracker.stable == Quality::Normal);
  abnormal = good;
  abnormal.sensor[3] = 1200;
  assert(classify(abnormal, Quality::Normal) == Quality::Critical);
  abnormal.sensor[0] = 5.8f;
  abnormal.sensor[1] = 10;
  assert(classify(abnormal, Quality::Normal) == Quality::Critical);

  ButtonDebounce button;
  assert(!button.update(true, 100));
  assert(!button.update(false, 110));
  assert(!button.update(true, 120));
  assert(!button.update(true, 154));
  assert(button.update(true, 155));
  assert(!button.update(true, 200));

  Backoff retry;
  assert(retry.ready(0));
  const uint32_t waits[] = {1000, 2000, 4000, 8000, 16000, 30000, 30000};
  for (uint32_t wait : waits) {
    retry.failed(100);
    assert(retry.waitMs == wait && !retry.ready(99 + wait) && retry.ready(100 + wait));
  }
  retry.reset();
  assert(retry.ready(100));

  OfflineBuffer<16> queue;
  for (uint32_t sequence = 1; sequence <= 17; ++sequence) {
    assert(queue.push({sequence, sequence * 10, 0, Mode::Demo, Reason::Scheduled, good}) == (sequence > 16));
  }
  assert(queue.size == 16 && queue.front()->sequence == 2);
  assert(!queue.remove(1) && queue.front()->sequence == 2);
  for (uint32_t sequence = 2; sequence <= 17; ++sequence) assert(queue.remove(sequence));
  assert(queue.front() == nullptr);
  puts("ADC mapping, schedules, hysteresis/recovery, button, offline queue and retry passed");
}

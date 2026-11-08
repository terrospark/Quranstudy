import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/noor/time_of_day.dart';

void main() {
  DayBand at(int h, int m) => dayBandAt(DateTime(2026, 11, 7, h, m));

  test('band boundaries', () {
    expect(at(4, 0), DayBand.fajr);
    expect(at(10, 59), DayBand.fajr);
    expect(at(11, 0), DayBand.midday);
    expect(at(15, 59), DayBand.midday);
    expect(at(16, 0), DayBand.maghrib);
    expect(at(19, 59), DayBand.maghrib);
    expect(at(20, 0), DayBand.night);
    expect(at(0, 0), DayBand.night);
    expect(at(3, 59), DayBand.night);
  });

  test('labels', () {
    expect(dayBandLabel(DayBand.fajr), 'AFTER FAJR');
    expect(dayBandLabel(DayBand.midday), 'MIDDAY');
    expect(dayBandLabel(DayBand.maghrib), 'AFTER MAGHRIB');
    expect(dayBandLabel(DayBand.night), 'NIGHT');
  });
}

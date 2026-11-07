/// Local calendar date as 'YYYY-MM-DD'.
String isoDate(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

/// Overridable clock for tests.
typedef Clock = DateTime Function();

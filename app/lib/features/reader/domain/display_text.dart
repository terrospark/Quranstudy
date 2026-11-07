final _footnote = RegExp('<sup[^>]*>.*?</sup>', dotAll: true);
final _tags = RegExp('<[^>]+>');

/// Translation text from the API can contain footnote markers such as
/// `<sup foot_note=123>1</sup>`. For display we hide the markup (and the footnote
/// numbers it wraps). The translation wording itself is untouched.
String translationForDisplay(String html) =>
    html.replaceAll(_footnote, '').replaceAll(_tags, '');

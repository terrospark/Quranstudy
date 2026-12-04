import { describe, expect, it } from 'vitest';
import { sanitizeTafsirHtml } from '../../src/content/tafsirHtml.js';

describe('sanitizeTafsirHtml', () => {
  it('keeps the allowed tags', () => {
    const html =
      '<h2>The Meaning of Iman</h2><p>Ibn <b>Kathir</b> <strong>said</strong>, <i>see</i> <em>this</em><br>next<sup>1</sup></p>' +
      '<ol><li>one</li></ol><ul><li>two</li></ul><blockquote>q</blockquote><h4>h</h4>';
    expect(sanitizeTafsirHtml(html)).toBe(html.replace('<br>', '<br/>'));
  });

  it('keeps Arabic text and the lang and class of spans only', () => {
    expect(
      sanitizeTafsirHtml(
        '<p lang="en" style="x">a <span class="arabic qpc" lang="ar" style="color:red" onclick="x()">يُؤْمِنُونَ</span></p>',
      ),
    ).toBe('<p>a <span lang="ar" class="arabic qpc">يُؤْمِنُونَ</span></p>');
  });

  it('removes scripts, styles and their contents', () => {
    expect(sanitizeTafsirHtml('<p>a<script>alert(1)</script>b<style>p{}</style>c</p>')).toBe(
      '<p>abc</p>',
    );
    expect(sanitizeTafsirHtml('<p>a<SCRIPT type="x">alert("<p>")</SCRIPT>b</p>')).toBe('<p>ab</p>');
    expect(sanitizeTafsirHtml('<iframe src="x">hidden</iframe><p>ok</p>')).toBe('<p>ok</p>');
  });

  it('drops event handlers and links but keeps their text', () => {
    expect(sanitizeTafsirHtml('<p onclick="steal()">x</p>')).toBe('<p>x</p>');
    expect(sanitizeTafsirHtml('<a href="javascript:alert(1)">click</a>')).toBe('click');
    expect(
      sanitizeTafsirHtml('<div><font color=red>text</font></div><img src=x onerror=alert(1)>'),
    ).toBe('text');
  });

  it('never lets a class or lang value carry markup or script', () => {
    expect(
      sanitizeTafsirHtml(
        '<span class="a&quot; onclick=&quot;x" lang="javascript:alert(1)">t</span>',
      ),
    ).toBe('<span>t</span>');
    expect(sanitizeTafsirHtml("<span class='\"><script>x</script>'>t</span>")).toBe(
      '<span>t</span>',
    );
  });

  it('escapes stray angle brackets and keeps entities as text', () => {
    expect(sanitizeTafsirHtml('<p>1 < 2 &amp; 3 > 2 &lt;b&gt; &#39;q&#39; &nbsp;</p>')).toBe(
      "<p>1 &lt; 2 &amp; 3 &gt; 2 &lt;b&gt; 'q'  </p>",
    );
  });

  it('balances nested and broken tags', () => {
    expect(sanitizeTafsirHtml('<p><b><i>x</b></i>')).toBe('<p><b><i>x</i></b></p>');
    expect(sanitizeTafsirHtml('</p>text</b><p>open')).toBe('text<p>open</p>');
    expect(sanitizeTafsirHtml('<p>a<!-- <script>x</script> -->b</p>')).toBe('<p>ab</p>');
    expect(sanitizeTafsirHtml('<p>cut off <b')).toBe('<p>cut off &lt;b</p>');
  });
});

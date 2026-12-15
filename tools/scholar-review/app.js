const state = {
  items: [],
};

const listEl = document.getElementById('list');
const reviewerEl = document.getElementById('reviewerId');
const fileEl = document.getElementById('fileInput');
const exportBtn = document.getElementById('exportBtn');

function render() {
  listEl.innerHTML = '';
  if (state.items.length === 0) {
    listEl.innerHTML =
      '<div class="panel">Load a drafted JSON file (from <code>fragmentDrafter</code> or existing curated JSON) to begin scholarly review.</div>';
    return;
  }

  state.items.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = 'panel';
    const reviewed = Boolean(item.scholarReviewed);
    card.innerHTML = `
      <div class="row" style="justify-content: space-between">
        <div>
          <strong>${item.verseKey ?? item.root ?? item.id}</strong>
          <span class="badge">${item.fragmentType ?? item.deviceType ?? 'hausa_cognate'}</span>
          <span class="badge ${reviewed ? 'ok' : ''}">${reviewed ? 'Reviewed by ' + item.reviewerId : 'Pending Review'}</span>
        </div>
        <button class="approve" data-idx="${idx}">${reviewed ? 'Revoke' : 'Mark Reviewed'}</button>
      </div>
      <div class="arabic">${item.sampleArabic ?? item.contrastArabic ?? item.hausaWord ?? ''}</div>
      <div class="row">
        <label>Consensus:
          <select data-consensus="${idx}">
            <option value="unanimous" ${item.consensusStatus === 'unanimous' ? 'selected' : ''}>Unanimous (Safe for under_13 & Stage 1-2)</option>
            <option value="majority_with_ikhtilaf" ${item.consensusStatus === 'majority_with_ikhtilaf' ? 'selected' : ''}>Majority with Ikhtilaf (Intermediate+)</option>
          </select>
        </label>
        <input data-note="${idx}" style="flex:1" placeholder="Optional ikhtilaf or Hausa bridge note" value="${item.ikhtilafNote?.en ?? item.bridgeNoteHa ?? ''}" />
      </div>
    `;
    listEl.appendChild(card);
  });

  listEl.querySelectorAll('button[data-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-idx'));
      const reviewer = reviewerEl.value.trim();
      if (!reviewer) {
        alert('Enter your Reviewer ID before marking rows scholar-reviewed.');
        return;
      }
      const item = state.items[idx];
      item.scholarReviewed = !item.scholarReviewed;
      item.reviewerId = item.scholarReviewed ? reviewer : null;
      item.reviewedAt = item.scholarReviewed ? new Date().toISOString() : null;
      render();
    });
  });

  listEl.querySelectorAll('select[data-consensus]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const idx = Number(sel.getAttribute('data-consensus'));
      state.items[idx].consensusStatus = sel.value;
    });
  });

  listEl.querySelectorAll('input[data-note]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.getAttribute('data-note'));
      const val = inp.value.trim();
      if ('bridgeNoteHa' in state.items[idx]) {
        state.items[idx].bridgeNoteHa = val;
      } else {
        state.items[idx].ikhtilafNote = val ? { en: val } : null;
      }
    });
  });
}

fileEl.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  const parsed = JSON.parse(text);
  state.items = Array.isArray(parsed) ? parsed : (parsed.fragments ?? parsed.items ?? []);
  render();
});

exportBtn.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ items: state.items }, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `scholar-curated-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

render();

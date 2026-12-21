(() => {
  function renderState(widget, cleared) {
    const checkbox = widget.querySelector('.project-file-clear');
    const button = widget.querySelector('[data-admin-file-remove]');
    const status = widget.querySelector('.project-file-status');
    if (checkbox) checkbox.checked = cleared;
    widget.dataset.cleared = String(cleared);
    if (button) {
      button.setAttribute('aria-pressed', String(cleared));
      button.textContent = cleared ? 'O‘chirishni bekor qilish' : 'Faylni o‘chirish';
    }
    if (status) status.textContent = cleared ? 'Fayl Save bosilganda o‘chiriladi.' : '';
  }

  // Delegation also handles new and cloned rows in Django's nested inlines.
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-admin-file-remove]');
    if (!button) return;
    const widget = button.closest('[data-admin-file-widget]');
    const checkbox = widget.querySelector('.project-file-clear');
    if (!checkbox || checkbox.disabled) return;
    const cleared = !checkbox.checked;
    if (cleared) widget.querySelector('input[type="file"]').value = '';
    renderState(widget, cleared);
  });

  document.addEventListener('change', (event) => {
    if (!event.target.matches('[data-admin-file-widget] input[type="file"]')) return;
    const widget = event.target.closest('[data-admin-file-widget]');
    if (event.target.files.length) renderState(widget, false);
  });
})();

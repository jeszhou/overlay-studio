if (document.getElementById('hero-title')) {
  function openLegacySection() {
    if (!['#compare', '#purchase'].includes(location.hash)) return;
    const page = document.documentElement.lang === 'en' ? 'versions.en.html' : 'versions.html';
    location.replace('./' + page + location.hash);
  }
  openLegacySection();
  window.addEventListener('hashchange', openLegacySection);
}

const copyButton = document.querySelector('[data-copy]');
if (copyButton && navigator.clipboard?.writeText) {
  const prompt = document.getElementById(copyButton.dataset.copy);
  const status = document.querySelector('.copy-status');
  copyButton.hidden = false;
  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(prompt.textContent);
      status.textContent = copyButton.dataset.copied;
    } catch {
      status.textContent = copyButton.dataset.failed;
    }
  });
}

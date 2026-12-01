/* Open supported standalone forms inside the signed-in workspace header. */
(function () {
  if (window.top !== window.self) {
    try {
      if (window.parent.location.origin === location.origin && window.parent.location.hash.indexOf('#form=') === 0) {
        document.documentElement.classList.add('workspace-embedded');
        var style = document.createElement('style');
        style.textContent = '@media screen { html.workspace-embedded .dashboard-back-standard { display:none !important } }';
        document.head.appendChild(style);
      }
    } catch (error) { /* Keep standalone navigation when the parent is inaccessible. */ }
    return;
  }
  if (!/^https?:$/.test(location.protocol)) return;
  var current = new URL(location.href);
  var workspace = new URL('index.html', current);
  workspace.hash = 'form=' + encodeURIComponent(current.pathname + current.search + current.hash);
  location.replace(workspace.href);
})();

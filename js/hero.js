/* Lowers and raises the exterior shades on the house illustration. */
(function () {
  'use strict';
  var header = document.querySelector('.site-header');
  var button = document.querySelector('.shade-toggle');
  if (!header || !button) return;

  button.hidden = false;
  button.addEventListener('click', function () {
    var down = header.classList.toggle('shades-down');
    button.textContent = down ? 'Raise the shades' : 'Lower the shades';
  });
})();

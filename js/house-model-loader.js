/* Loads the 3D house model when its section nears the viewport. */
(function () {
  'use strict';
  var section = document.querySelector('.model-section');
  if (!section || !window.IntersectionObserver || !window.ResizeObserver) return;
  var probe = document.createElement('canvas');
  if (!probe.getContext('webgl2')) return;  // the page works without the model
  section.hidden = false;

  var base = document.currentScript.src;
  var observer = new IntersectionObserver(function (entries) {
    if (!entries.some(function (e) { return e.isIntersecting; })) return;
    observer.disconnect();
    import(new URL('house-model.js', base).href).then(function (module) {
      module.createHouseModel(section);
      section.classList.add('ready');
    }).catch(function (error) {
      console.error(error);
      section.hidden = true;
    });
  }, { rootMargin: '800px' });
  observer.observe(section);
})();

(function () {
  'use strict';

  document.querySelectorAll('[data-carousel]').forEach(initCarousel);

  function initCarousel(root) {
    var track = root.querySelector('.carousel__track');
    var slides = Array.prototype.slice.call(root.querySelectorAll('.carousel__slide'));
    var dotsContainer = root.querySelector('.carousel__dots');
    var prevBtn = root.querySelector('.carousel__arrow--prev');
    var nextBtn = root.querySelector('.carousel__arrow--next');
    var status = root.querySelector('[data-carousel-status]');
    if (!track || slides.length === 0) return;

    var index = 0;
    var dots = [];

    slides.forEach(function (slide, i) {
      slide.setAttribute('role', 'group');
      slide.setAttribute('aria-roledescription', 'slide');
      slide.setAttribute('aria-label', (i + 1) + ' of ' + slides.length);

      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'carousel__dot';
      dot.setAttribute('role', 'tab');
      dot.setAttribute('aria-label', 'Go to card ' + (i + 1) + ' of ' + slides.length);
      dot.addEventListener('click', function () { goTo(i); });
      dotsContainer.appendChild(dot);
      dots.push(dot);
    });

    function goTo(newIndex) {
      index = (newIndex + slides.length) % slides.length;
      track.style.transform = 'translateX(-' + (index * 100) + '%)';
      dots.forEach(function (dot, i) {
        dot.setAttribute('aria-selected', i === index ? 'true' : 'false');
      });
      if (status) {
        var heading = slides[index].querySelector('h3');
        status.textContent = 'Card ' + (index + 1) + ' of ' + slides.length + (heading ? ': ' + heading.textContent : '');
      }
    }

    if (prevBtn) prevBtn.addEventListener('click', function () { goTo(index - 1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { goTo(index + 1); });

    root.setAttribute('role', 'region');
    root.setAttribute('aria-roledescription', 'carousel');
    root.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(index - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); goTo(index + 1); }
    });

    // Basic swipe support
    var viewport = root.querySelector('.carousel__viewport');
    var startX = null;
    viewport.addEventListener('pointerdown', function (e) { startX = e.clientX; });
    viewport.addEventListener('pointerup', function (e) {
      if (startX === null) return;
      var delta = e.clientX - startX;
      if (Math.abs(delta) > 40) goTo(delta < 0 ? index + 1 : index - 1);
      startX = null;
    });

    root.classList.add('carousel--active');
    goTo(0);
  }
})();

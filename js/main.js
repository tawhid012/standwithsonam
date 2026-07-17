document.addEventListener('DOMContentLoaded', () => {
  // Mobile nav toggle
  const navToggle = document.querySelector('.nav-toggle');
  const navList = document.querySelector('nav ul');
  if (navToggle && navList) {
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-controls', 'primary-navigation');
    navList.id = 'primary-navigation';
    navToggle.addEventListener('click', () => {
      const isOpen = navToggle.classList.toggle('open');
      navList.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', String(isOpen));
    });
    navList.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
      navToggle.classList.remove('open');
      navList.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
    }));
  }

  // Sticky Navigation
  const header = document.querySelector('header');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 50) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  });

  // Reveal Animations on Scroll
  const revealElements = document.querySelectorAll('.reveal');
  const observerOptions = {
    root: null,
    rootMargin: '0px',
    threshold: 0.15
  };

  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('active');
        observer.unobserve(entry.target);
      }
    });
  }, observerOptions);

  revealElements.forEach(el => {
    revealObserver.observe(el);
  });

  // Number Counter Animation
  const numElements = document.querySelectorAll('.num-count');
  let startedCounting = false;

  const countObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting && !startedCounting) {
        startedCounting = true;
        numElements.forEach(el => {
          const target = parseInt(el.getAttribute('data-target'));
          const duration = 2000; // 2 seconds
          const stepTime = Math.abs(Math.floor(duration / target));
          
          let current = 0;
          const timer = setInterval(() => {
            current += 1;
            el.textContent = current;
            if (current >= target) {
              clearInterval(timer);
              el.textContent = target; // ensure exact match
            }
          }, stepTime);
        });
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });

  const factsSection = document.getElementById('facts');
  if (factsSection) {
    countObserver.observe(factsSection);
  }
});

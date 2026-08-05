/* ==========================================================================
   Sparkle — script.js
   Vanilla JavaScript. No frameworks, no dependencies.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

  /* ------------------------------------------------------------------
     Mobile navigation toggle
     ------------------------------------------------------------------ */
  var navToggle = document.getElementById('navToggle');
  var navLinks = document.getElementById('navLinks');

  if (navToggle && navLinks) {
    navToggle.addEventListener('click', function () {
      var isOpen = navLinks.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    // Close the menu after choosing a link (mobile)
    navLinks.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        navLinks.classList.remove('is-open');
        navToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ------------------------------------------------------------------
     Scroll reveal — sections fade and lift into view once, gently
     ------------------------------------------------------------------ */
  var revealEls = document.querySelectorAll('.reveal');

  if ('IntersectionObserver' in window && revealEls.length) {
    var revealObserver = new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });

    revealEls.forEach(function (el) { revealObserver.observe(el); });
  } else {
    // No IntersectionObserver support — just show everything
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ------------------------------------------------------------------
     Launch Challenge registration
     Reads ?code=XXXX from the URL — that's what a bottle's QR deep-link
     provides. If present, this talks to the real /api endpoints
     (see api/register.js, api/validate-serial.js). Those endpoints only
     respond once the site is deployed with real Supabase/SMS credentials
     — until then, calls will fail and the form falls back to a clear
     "not live yet" message rather than pretending to succeed.

     If no code is present (someone just browsing the site directly,
     not via a bottle scan), the form stays in preview mode so visitors
     can see how it works without submitting a fake entry.
     ------------------------------------------------------------------ */
  var form = document.getElementById('registrationForm');
  var errorEl = document.getElementById('formError');
  var confirmEl = document.getElementById('formConfirm');
  var confirmEyebrow = document.getElementById('confirmEyebrow');
  var confirmText = document.getElementById('confirmText');
  var badgeEl = document.getElementById('formBadge');
  var submitBtn = document.getElementById('formSubmit');

  var params = new URLSearchParams(window.location.search);
  var scannedCode = params.get('code');

  checkPublishedResults();

  var ERROR_MESSAGES = {
    missing_fields: 'Enter your name and phone number to continue.',
    age_not_confirmed: 'Confirm you are 18 or older to register.',
    entry_limit_reached: "You've reached the limit of 3 entries for this Challenge.",
    code_already_used: 'This bottle has already been registered.',
    invalid_code: "We couldn't recognize this code. Try scanning the QR code again.",
    server_error: 'Something went wrong on our end. Please try again in a moment.',
    network_error: "Couldn't reach the server. Check your connection and try again."
  };

  if (form) {
    if (scannedCode) {
      checkCodeStatus(scannedCode);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var name = form.name.value.trim();
      var phone = form.phone.value.trim();
      var age = form.age.checked;

      if (!name || !phone) return showError(ERROR_MESSAGES.missing_fields);
      if (!age) return showError(ERROR_MESSAGES.age_not_confirmed);

      hideError();

      if (scannedCode) {
        submitRealEntry(scannedCode, name, phone, age);
      } else {
        // No bottle code in the URL — preview only, nothing is saved.
        showConfirm("You're in — preview", "We'll text " + phone + ' before the draw. Limit of 3 entries per person.');
      }
    });
  }

  function checkPublishedResults() {
    var resultsBox = document.getElementById('resultsBox');
    if (!resultsBox) return;

    fetch('/api/results')
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (!data.drawn) return;

        var summaryEl = document.getElementById('resultsSummary');
        var winnersEl = document.getElementById('resultsWinners');
        summaryEl.textContent = data.winnerCount + ' entries were selected using publicly announced seed "' + data.seed + '".';
        winnersEl.textContent = 'Winning entry numbers: ' + data.winningEntryNumbers.map(function (n) { return '#' + n; }).join(', ');
        resultsBox.hidden = false;
      })
      .catch(function () { /* results endpoint not deployed yet — say nothing, don't error the page */ });
  }

  function checkCodeStatus(code) {
    fetch('/api/validate-serial?code=' + encodeURIComponent(code))
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data.status === 'used') {
          lockForm('Already registered', 'This bottle has already been entered into the Launch Challenge.');
        } else if (data.status === 'invalid') {
          lockForm('Code not recognized', "We couldn't verify this code. Try scanning the QR code on your bottle again.");
        } else if (badgeEl) {
          badgeEl.textContent = 'Verified bottle — ready to register';
        }
      })
      .catch(function () {
        // The API isn't deployed yet, or the network request failed.
        // Fail safe: stay in preview mode rather than blocking the visitor.
        if (badgeEl) badgeEl.textContent = 'Preview — registration opens at launch';
      });
  }

  function submitRealEntry(code, name, phone, age) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Registering…';

    fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code, name: name, phone: phone, ageConfirmed: age })
    })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data.success) {
          showConfirm(
            "You're in! Entry #" + data.entry_number,
            "We've texted " + phone + ' to confirm. Watch for the live draw announcement.'
          );
        } else {
          showError(ERROR_MESSAGES[data.error] || ERROR_MESSAGES.server_error);
          resetSubmitButton();
        }
      })
      .catch(function () {
        showError(ERROR_MESSAGES.network_error);
        resetSubmitButton();
      });
  }

  function resetSubmitButton() {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Register My Entry';
  }

  function lockForm(eyebrow, message) {
    form.hidden = true;
    confirmEyebrow.textContent = eyebrow;
    confirmText.textContent = message;
    confirmEl.hidden = false;
  }

  function showConfirm(eyebrow, message) {
    form.hidden = true;
    confirmEyebrow.textContent = eyebrow;
    confirmText.textContent = message;
    confirmEl.hidden = false;
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function hideError() {
    errorEl.textContent = '';
    errorEl.hidden = true;
  }

});
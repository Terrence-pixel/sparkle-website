// admin/admin.js
// Vanilla JS. The "auth" here is a shared secret sent as a header on every
// admin API call — adequate for a small internal tool that's never linked
// from the public site, not a substitute for real user accounts if this
// grows past one or two trusted operators.

document.addEventListener('DOMContentLoaded', function () {
  var gate = document.getElementById('gate');
  var dashboard = document.getElementById('dashboard');
  var adminSecretInput = document.getElementById('adminSecret');
  var unlockBtn = document.getElementById('unlockBtn');
  var gateError = document.getElementById('gateError');

  var statCount = document.getElementById('statCount');
  var regTableBody = document.getElementById('regTableBody');

  var drawPending = document.getElementById('drawPending');
  var drawDone = document.getElementById('drawDone');
  var drawDoneMsg = document.getElementById('drawDoneMsg');
  var seedInput = document.getElementById('seedInput');
  var winnerCountInput = document.getElementById('winnerCountInput');
  var runDrawBtn = document.getElementById('runDrawBtn');
  var drawMsg = document.getElementById('drawMsg');

  var adminSecret = '';

  unlockBtn.addEventListener('click', function () {
    adminSecret = adminSecretInput.value.trim();
    if (!adminSecret) return;
    loadDashboard();
  });

  function loadDashboard() {
    fetch('/api/admin/registrations', {
      headers: { 'x-admin-secret': adminSecret }
    })
      .then(function (res) {
        if (res.status === 401) throw new Error('unauthorized');
        if (!res.ok) throw new Error('server_error');
        return res.json();
      })
      .then(function (data) {
        gate.classList.add('hidden');
        dashboard.classList.remove('hidden');
        renderRegistrations(data);
        checkResults();
      })
      .catch(function (err) {
        gateError.textContent = err.message === 'unauthorized'
          ? 'Incorrect key.'
          : "Couldn't reach the admin API — it may not be deployed yet.";
        gateError.classList.remove('hidden');
      });
  }

  function renderRegistrations(data) {
    statCount.textContent = data.count;
    regTableBody.innerHTML = '';
    data.registrations.forEach(function (r) {
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td>#' + r.entry_number + '</td>' +
        '<td>' + escapeHtml(r.name) + '</td>' +
        '<td>' + escapeHtml(r.phone) + '</td>' +
        '<td class="' + (r.is_selected ? 'winner' : '') + '">' + (r.is_selected ? 'Selected' : '—') + '</td>';
      regTableBody.appendChild(tr);
    });
  }

  function checkResults() {
    fetch('/api/results')
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data.drawn) {
          drawPending.classList.add('hidden');
          drawDone.classList.remove('hidden');
          drawDoneMsg.textContent =
            'Draw complete — seed "' + data.seed + '", ' + data.winnerCount + ' winners selected on ' +
            new Date(data.runAt).toLocaleString() + '.';
        }
      })
      .catch(function () { /* results endpoint not deployed yet — leave the draw panel as pending */ });
  }

  runDrawBtn.addEventListener('click', function () {
    var seed = seedInput.value.trim();
    var winnerCount = parseInt(winnerCountInput.value, 10) || 100;

    if (!seed) {
      showDrawMsg('Enter a public seed before running the draw.', true);
      return;
    }
    if (!confirm('This runs the draw once, permanently, for ' + winnerCount + ' winners using seed "' + seed + '". Continue?')) {
      return;
    }

    runDrawBtn.disabled = true;
    runDrawBtn.textContent = 'Running…';

    fetch('/api/admin/run-draw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-secret': adminSecret },
      body: JSON.stringify({ seed: seed, winnerCount: winnerCount })
    })
      .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
      .then(function (result) {
        if (!result.ok) {
          var messages = {
            draw_already_run: 'A draw has already been run — this can only happen once.',
            no_entries: 'There are no registrations to draw from yet.',
            seed_required: 'Enter a public seed before running the draw.'
          };
          showDrawMsg(messages[result.data.error] || 'Something went wrong running the draw.', true);
          runDrawBtn.disabled = false;
          runDrawBtn.textContent = 'Run the Draw';
          return;
        }
        loadDashboard();
      })
      .catch(function () {
        showDrawMsg("Couldn't reach the server.", true);
        runDrawBtn.disabled = false;
        runDrawBtn.textContent = 'Run the Draw';
      });
  });

  function showDrawMsg(text, isError) {
    drawMsg.textContent = text;
    drawMsg.className = 'msg ' + (isError ? 'error' : 'ok');
    drawMsg.classList.remove('hidden');
  }

  function escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
});
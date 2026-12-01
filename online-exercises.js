'use strict';

(() => {
  const api = 'https://oss.exercisedb.dev/api/v1/exercises';
  const attribution = '<a href="https://oss.exercisedb.dev/docs" target="_blank" rel="noopener noreferrer">Exercise data and demonstrations by ExerciseDB</a>';
  const aliases = new Map([
    ['rope wave swing', 'battle rope'],
    ['rope wave swings', 'battle rope'],
    ['rope waves', 'battle rope'],
    ['regular deadlift', 'barbell deadlift'],
    ['conventional deadlift', 'barbell deadlift'],
  ]);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
  const label = name => name.charAt(0).toUpperCase() + name.slice(1);
  const normalize = name => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const validId = id => typeof id === 'string' && /^[a-z0-9]{1,32}$/i.test(id);
  const textList = input => Array.isArray(input)
    ? input.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean)
    : [];
  let latestSearch = null;

  async function fetchData(url) {
    const response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 429) throw new Error('ExerciseDB is busy. Wait a moment and try again.');
    if (!response.ok) throw new Error('ExerciseDB could not load. Try again in a moment.');
    return (await response.json()).data;
  }

  function exerciseDetails(data, id) {
    if (data?.exerciseId !== id || typeof data.name !== 'string' || !data.name.trim()) {
      throw new Error('ExerciseDB did not return a guide for this exercise.');
    }
    const equipment = textList(data.equipments);
    const name = label(data.name.trim());
    const timed = /\bbattling ropes\b|\bbattle ropes?\b/i.test(name);
    const cardio = !timed && textList(data.bodyParts).some(part => part.toLowerCase() === 'cardio');
    const bodyweight = equipment.some(item => normalize(item) === 'body weight' || normalize(item) === 'bodyweight');
    const unit = timed ? 'sec' : cardio ? 'min' : bodyweight ? 'reps' : 'kg';
    const image = `https://static.exercisedb.dev/media/${id}.gif`;
    return {
      id: 'exercisedb-' + id,
      name,
      image: data.gifUrl === image ? image : '',
      muscles: [...new Set([...textList(data.targetMuscles), ...textList(data.secondaryMuscles)].map(label))],
      instructions: textList(data.instructions).map(step => step.replace(/^step\s*:?\s*\d+\s*[:.)-]?\s*/i, '')),
      onlineSource: 'ExerciseDB',
      unit,
      sets: cardio ? 1 : 3,
      dose: { sec: 'Seconds per set', min: 'Minutes', reps: 'Reps', kg: 'Weight and reps' }[unit],
      ...(timed ? { timer: false } : {}),
      ...(cardio ? { stage: 'cardio' } : {}),
    };
  }

  function guide(exercise) {
    const steps = textList(exercise.instructions);
    return `<div class="stack">
      ${exercise.muscles.length ? `<div><b>Muscles worked</b><p>${escape(exercise.muscles.join(', '))}</p></div>` : ''}
      ${steps.length ? `<div><b>Exercise guide</b><ol>${steps.map(step => `<li>${escape(step)}</li>`).join('')}</ol></div>` : '<p class="muted">ExerciseDB has no written guide for this exercise.</p>'}
      <p class="tiny muted">${attribution}</p>
    </div>`;
  }

  function page(programmeName, sessionAction) {
    const backLabel = sessionAction ? 'Edit this workout' : programmeName ? 'Edit ' + programmeName : 'Custom workout';
    return `<div id="online-exercise-search"${programmeName ? ` data-programme="${escape(programmeName)}"` : ''}${sessionAction ? ` data-session-action="${sessionAction}"` : ''}>
      <button type="button" class="back" data-page="${sessionAction ? 'session-exercises' : 'custom'}">← ${escape(backLabel)}</button>
      <h1>Search online exercises</h1>
      <form class="panel stack" id="online-search-form">
        <label class="field-label" for="online-exercise-query">Exercise name</label>
        <input class="search" id="online-exercise-query" type="search" maxlength="100" required placeholder="e.g. skull crusher" autocomplete="off">
        <button type="submit" class="btn primary">Search</button>
      </form>
      <p id="online-search-status" class="muted" role="status"></p>
      <div id="online-search-results"></div>
      <p class="tiny muted" id="online-search-credit">${attribution}</p>
    </div>`;
  }

  function mounted(onAdd, onZoom) {
    const screen = document.querySelector('#online-exercise-search');
    if (!screen) return;
    const form = screen.querySelector('#online-search-form');
    const field = screen.querySelector('#online-exercise-query');
    const results = screen.querySelector('#online-search-results');
    const status = screen.querySelector('#online-search-status');
    let request = 0;

    function showNames(search, focusId) {
      const { query, names } = search;
      status.textContent = names.length
        ? (names.some(item => normalize(item.name).includes(normalize(query))) ? 'Choose an exercise to view its guide.' : 'Suggested matches')
        : 'No matches found. Try a shorter or different exercise name.';
      results.innerHTML = names.map(item => `<button type="button" class="btn secondary full" data-exercise-id="${item.id}">${escape(item.name)}</button>`).join('');
      for (const button of results.querySelectorAll('[data-exercise-id]')) {
        button.onclick = () => showDetails(search, button.dataset.exerciseId);
        if (button.dataset.exerciseId === focusId) button.focus();
      }
    }

    async function showDetails(search, id) {
      const current = ++request;
      status.textContent = 'Loading the guide…';
      results.replaceChildren();
      try {
        const data = await fetchData(api + '/' + encodeURIComponent(id));
        if (!screen.isConnected || current !== request) return;
        const exercise = exerciseDetails(data, id);
        status.textContent = '';
        results.innerHTML = `<section class="panel stack">
          <h2 tabindex="-1">${escape(exercise.name)}</h2>
          ${exercise.image ? `<button type="button" class="detail-zoom" id="online-exercise-zoom">
            <img class="detail-art" src="${escape(exercise.image)}" alt="Demonstration of ${escape(exercise.name)}" referrerpolicy="no-referrer">
            <span>Enlarge demonstration</span>
          </button><p class="muted" id="online-exercise-no-image" hidden>The demonstration is unavailable.</p>` : '<p class="muted">ExerciseDB has no demonstration for this exercise.</p>'}
          ${guide(exercise)}
          <div class="action-row">
            <button type="button" class="btn secondary" id="online-exercise-discard">Discard</button>
            <button type="button" class="btn primary" id="online-exercise-add">${screen.dataset.sessionAction === 'replace' ? 'Replace exercise' : screen.dataset.sessionAction === 'add' ? 'Add to this workout' : 'Add to ' + (screen.dataset.programme ? escape(screen.dataset.programme) : 'custom workout')}</button>
          </div>
        </section>`;
        const zoom = results.querySelector('#online-exercise-zoom');
        if (zoom) {
          zoom.onclick = () => onZoom(exercise.name, exercise.image);
          const image = zoom.querySelector('img');
          const hideBrokenImage = () => {
            zoom.remove();
            results.querySelector('#online-exercise-no-image').hidden = false;
          };
          image.addEventListener('error', hideBrokenImage, { once: true });
          if (image.complete && !image.naturalWidth) hideBrokenImage();
        }
        results.querySelector('#online-exercise-discard').onclick = () => showNames(search, id);
        results.querySelector('#online-exercise-add').onclick = () => onAdd(exercise);
        results.querySelector('h2').focus();
      } catch (error) {
        if (!screen.isConnected || current !== request) return;
        showNames(search, id);
        status.textContent = error.message || 'Could not load the guide. Try again.';
      }
    }

    form.onsubmit = async event => {
      event.preventDefault();
      const query = field.value.trim();
      const normalized = normalize(query);
      if (!normalized) {
        status.textContent = 'Enter an exercise name.';
        return;
      }
      const term = aliases.get(normalized) || normalized;
      const current = ++request;
      status.textContent = 'Searching ExerciseDB…';
      results.replaceChildren();
      try {
        const url = new URL(api + '/search');
        url.searchParams.set('search', term);
        url.searchParams.set('limit', '8');
        const data = await fetchData(url.href);
        if (!screen.isConnected || current !== request) return;
        if (!Array.isArray(data)) throw new Error('ExerciseDB search is temporarily unavailable.');
        const names = new Map();
        for (const item of data) {
          if (validId(item?.exerciseId) && typeof item.name === 'string' && item.name.trim()) {
            const key = normalize(item.name);
            if (!names.has(key)) names.set(key, { id: item.exerciseId, name: label(item.name.trim()) });
          }
        }
        latestSearch = { query, names: [...names.values()] };
        showNames(latestSearch);
      } catch (error) {
        if (screen.isConnected && current === request) status.textContent = error.message || 'Could not search ExerciseDB. Try again.';
      }
    };
    if (latestSearch) {
      field.value = latestSearch.query;
      showNames(latestSearch);
    }
  }

  window.MyStrengthOnline = { page, mounted, guide };
})();

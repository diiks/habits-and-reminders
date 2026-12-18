'use strict';

const STORAGE_KEYS = {
  habits: 'habitsTracker.habits',
  reminders: 'habitsTracker.reminders',
  openGroups: 'habitsTracker.openGroups'
};

const SPECIAL_GROUP = 'Удаляшки';

const $ = (id) => document.getElementById(id);

let habits = [];
let reminders = [];
let openGroups = {};
let editingHabitId = null;
let editingReminderId = null;
let toastTimer = null;

let calendarMonth = new Date();
let selectedDate = todayKey();

function uid() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function dateKey(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function todayKey() {
  return dateKey(new Date());
}

function formatDateRu(key) {
  return new Date(`${key}T12:00:00`).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function loadData() {
  try {
    habits = JSON.parse(localStorage.getItem(STORAGE_KEYS.habits) || '[]');
    reminders = JSON.parse(localStorage.getItem(STORAGE_KEYS.reminders) || '[]');
    openGroups = JSON.parse(localStorage.getItem(STORAGE_KEYS.openGroups) || '{}');
  } catch {
    habits = [];
    reminders = [];
    openGroups = {};
  }
  if (!Array.isArray(habits)) habits = [];
  if (!Array.isArray(reminders)) reminders = [];
  if (!openGroups || typeof openGroups !== 'object') openGroups = {};
}

function saveData() {
  localStorage.setItem(STORAGE_KEYS.habits, JSON.stringify(habits));
  localStorage.setItem(STORAGE_KEYS.reminders, JSON.stringify(reminders));
  localStorage.setItem(STORAGE_KEYS.openGroups, JSON.stringify(openGroups));
}

function showToast(message) {
  const element = $('toast');
  if (!element) return;
  element.textContent = message;
  element.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('show'), 2500);
}

function openDialog(id) {
  const dialog = $(id);
  if (!dialog) return;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

function closeDialog(id) {
  const dialog = $(id);
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function setValue(id, value) {
  const el = $(id);
  if (el) el.value = value ?? '';
}

/* =========================================
   HABITS + GROUPS
========================================= */

function isHabitDoneToday(habit) {
  return (habit.completedDates || []).includes(todayKey());
}

function habitStreak(habit) {
  const dates = new Set(habit.completedDates || []);
  let streak = 0;
  const cursor = new Date();
  if (!dates.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (dates.has(dateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function pluralDays(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'день';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'дня';
  return 'дней';
}

function getGroups() {
  const set = new Set();
  habits.forEach(h => {
    const g = (h.group || '').trim();
    if (g && g !== SPECIAL_GROUP) set.add(g);
  });
  return [...set].sort((a, b) => a.localeCompare(b, 'ru'));
}

function fillGroupSelect() {
  const select = $('inputHabitGroup');
  if (!select) return;

  const groups = getGroups();
  const current = select.value;
  select.innerHTML =
    `<option value="${escapeHTML(SPECIAL_GROUP)}">${escapeHTML(SPECIAL_GROUP)}</option>` +
    '<option value="">Без раздела</option>' +
    groups.map(g => `<option value="${escapeHTML(g)}">${escapeHTML(g)}</option>`).join('');

  if (current === SPECIAL_GROUP || groups.includes(current) || current === '') {
    select.value = current;
  } else {
    select.value = SPECIAL_GROUP;
  }
}

function renderHabits() {
  const container = $('habitsList');
  const empty = $('habitsEmpty');
  if (!container) return;

  const today = todayKey();
  const total = habits.length;
  const doneToday = habits.filter(isHabitDoneToday).length;

  setText('todayDateLabel', formatDateRu(today));
  setText('todayProgressLabel', `${doneToday} / ${total}`);
  const fill = $('todayProgressFill');
  if (fill) fill.style.width = total ? `${doneToday / total * 100}%` : '0%';

  empty?.classList.toggle('hidden', total > 0);

  const groups = getGroups();
  const grouped = new Map();

  grouped.set(SPECIAL_GROUP, habits.filter(h => (h.group || '').trim() === SPECIAL_GROUP));
  grouped.set('', habits.filter(h => !(h.group || '').trim()));
  groups.forEach(g => {
    grouped.set(g, habits.filter(h => (h.group || '').trim() === g));
  });

  const sections = [];
  sections.push(renderGroup(SPECIAL_GROUP, SPECIAL_GROUP, grouped.get(SPECIAL_GROUP), true));

  if (grouped.get('').length) {
    sections.push(renderGroup('', 'Без раздела', grouped.get('')));
  }
  groups.forEach(g => {
    sections.push(renderGroup(g, g, grouped.get(g)));
  });

  container.innerHTML = sections.join('');
}

function renderGroup(key, title, list, special = false) {
  const isOpen = special ? true : !!openGroups[key];
  const total = list.length;
  const done = list.filter(isHabitDoneToday).length;

  const cardClass = [
    'group-card',
    isOpen ? 'open' : '',
    special ? 'special' : ''
  ].filter(Boolean).join(' ');

  return `
    <section class="${cardClass}" data-group-card="${escapeHTML(key)}">
      <button class="group-header" data-toggle-group="${escapeHTML(key)}" type="button">
        <span class="group-title">
          <strong>${escapeHTML(title)}</strong>
          <small>${done} / ${total} сегодня</small>
        </span>
        <span class="group-chevron">▾</span>
      </button>
      ${isOpen ? `
        <div class="group-body">
          ${list.length
            ? list.map(renderHabitCard).join('')
            : '<div class="empty-state" style="padding:14px 8px">Пусто — добавь задачу в этот раздел</div>'}
        </div>
      ` : ''}
    </section>
  `;
}

function renderHabitCard(habit) {
  const done = isHabitDoneToday(habit);
  const streak = habitStreak(habit);
  const streakLabel = streak > 0
    ? `Серия: ${streak} ${pluralDays(streak)}`
    : 'Серия: пока 0';

  return `
    <article class="list-item habit-card ${done ? 'done' : ''}" data-habit-id="${habit.id}">
      <div class="habit-row">
        <button class="habit-check ${done ? 'done' : ''}"
          data-toggle-habit="${habit.id}" type="button"
          aria-label="${done ? 'Отменить выполнение' : 'Отметить выполненным'}">
          ${done ? '🔥' : ''}
        </button>
        <div class="habit-main">
          <strong>${escapeHTML(habit.name)}</strong>
          <small>${escapeHTML(streakLabel)}</small>
        </div>
        <div class="habit-actions">
          <button class="row-icon-button" data-edit-habit="${habit.id}" type="button" aria-label="Изменить">✎</button>
          <button class="row-icon-button" data-delete-habit="${habit.id}" type="button" aria-label="Удалить">×</button>
        </div>
      </div>
    </article>
  `;
}

function toggleHabit(id) {
  const habit = habits.find(item => item.id === id);
  if (!habit) return;

  // Удаляшки: после отметки привычка удаляется навсегда
  if ((habit.group || '').trim() === SPECIAL_GROUP) {
    habits = habits.filter(item => item.id !== id);
    saveData();
    renderHabits();
    showToast('Сделано и удалено 🔥');
    return;
  }

  habit.completedDates = habit.completedDates || [];
  const today = todayKey();
  const index = habit.completedDates.indexOf(today);
  if (index >= 0) {
    habit.completedDates.splice(index, 1);
    showToast('Отметка снята');
  } else {
    habit.completedDates.push(today);
    showToast('Привычка выполнена 🔥');
  }
  saveData();
  renderHabits();
}

function toggleGroup(key) {
  if (key === SPECIAL_GROUP) return;
  openGroups[key] = !openGroups[key];
  saveData();
  renderHabits();
}

function openHabitDialog(id = null) {
  editingHabitId = id;
  const habit = id ? habits.find(item => item.id === id) : null;

  setText('habitModalTitle', habit ? 'Изменить привычку' : 'Новая привычка');
  $('habitForm')?.reset();
  fillGroupSelect();

  if (habit) {
    setValue('inputHabitName', habit.name);
    setValue('inputHabitGroup', habit.group || '');
    setValue('inputNewGroup', '');
  } else {
    setValue('inputHabitGroup', SPECIAL_GROUP);
  }
  openDialog('habitDialog');
}

function saveHabitFromForm(event) {
  event.preventDefault();
  const name = $('inputHabitName').value.trim();
  const newGroup = $('inputNewGroup').value.trim();
  const selectedGroup = $('inputHabitGroup').value;
  const group = newGroup || selectedGroup || '';

  if (!name) {
    showToast('Введи название привычки');
    return;
  }

  if (editingHabitId) {
    const habit = habits.find(item => item.id === editingHabitId);
    if (habit) {
      habit.name = name;
      habit.group = group;
    }
  } else {
    habits.push({
      id: uid(),
      name,
      group,
      completedDates: [],
      createdAt: new Date().toISOString()
    });
  }

  editingHabitId = null;
  saveData();
  closeDialog('habitDialog');
  renderHabits();
  showToast('Сохранено');
}

function deleteHabit(id) {
  if (!confirm('Удалить привычку?')) return;
  habits = habits.filter(item => item.id !== id);
  saveData();
  renderHabits();
  showToast('Привычка удалена');
}

/* =========================================
   REMINDERS
========================================= */

function renderCalendar() {
  const grid = $('calendarGrid');
  const label = $('calendarMonthLabel');
  if (!grid) return;

  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();

  label.textContent = calendarMonth.toLocaleDateString('ru-RU', {
    month: 'long',
    year: 'numeric'
  });

  const firstDay = new Date(year, month, 1);
  const startWeekday = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const reminderDates = new Set(reminders.map(item => item.date));
  const today = todayKey();

  let html = '';
  for (let i = 0; i < startWeekday; i++) html += '<div class="calendar-day empty"></div>';
  for (let day = 1; day <= daysInMonth; day++) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const classes = ['calendar-day'];
    if (key === today) classes.push('today');
    if (key === selectedDate) classes.push('selected');
    html += `
      <button class="${classes.join(' ')}" data-calendar-day="${key}" type="button">
        ${day}
        ${reminderDates.has(key) ? '<span class="dot"></span>' : ''}
      </button>
    `;
  }
  grid.innerHTML = html;
}

function renderReminders() {
  const list = $('remindersList');
  const empty = $('remindersEmpty');
  if (!list) return;

  setText('selectedDateLabel', formatDateRu(selectedDate));

  const dayReminders = reminders
    .filter(item => item.date === selectedDate)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));

  empty?.classList.toggle('hidden', dayReminders.length > 0);

  list.innerHTML = dayReminders.map(item => `
    <article class="list-item reminder-card" data-reminder-id="${item.id}">
      <div class="reminder-row">
        <button class="habit-check ${item.done ? 'done' : ''}"
          data-toggle-reminder="${item.id}" type="button"
          aria-label="${item.done ? 'Снять отметку' : 'Отметить выполненным'}">
          ${item.done ? '✅' : ''}
        </button>
        <div class="reminder-main">
          <strong>${escapeHTML(item.text)}</strong>
        </div>
        <div class="reminder-actions">
          <button class="row-icon-button" data-edit-reminder="${item.id}" type="button" aria-label="Изменить">✎</button>
          <button class="row-icon-button" data-delete-reminder="${item.id}" type="button" aria-label="Удалить">×</button>
        </div>
      </div>
    </article>
  `).join('');
}

function toggleReminder(id) {
  const reminder = reminders.find(item => item.id === id);
  if (!reminder) return;
  reminder.done = !reminder.done;
  saveData();
  renderReminders();
  showToast(reminder.done ? 'Выполнено ✅' : 'Отметка снята');
}

function openReminderDialog(id = null) {
  editingReminderId = id;
  const reminder = id ? reminders.find(item => item.id === id) : null;

  setText('reminderModalTitle', reminder ? 'Изменить напоминание' : 'Новое напоминание');
  $('reminderForm')?.reset();
  if (reminder) {
    setValue('inputReminderDate', reminder.date);
    setValue('inputReminderText', reminder.text);
  } else {
    setValue('inputReminderDate', selectedDate);
  }
  openDialog('reminderDialog');
}

function saveReminderFromForm(event) {
  event.preventDefault();
  const date = $('inputReminderDate').value;
  const text = $('inputReminderText').value.trim();
  if (!date || !text) {
    showToast('Укажи дату и текст напоминания');
    return;
  }

  if (editingReminderId) {
    const reminder = reminders.find(item => item.id === editingReminderId);
    if (reminder) {
      reminder.date = date;
      reminder.text = text;
    }
  } else {
    reminders.push({
      id: uid(),
      date,
      text,
      done: false,
      createdAt: new Date().toISOString()
    });
  }

  editingReminderId = null;
  selectedDate = date;
  saveData();
  closeDialog('reminderDialog');
  renderCalendar();
  renderReminders();
  showToast('Напоминание сохранено');
}

function deleteReminder(id) {
  if (!confirm('Удалить напоминание?')) return;
  reminders = reminders.filter(item => item.id !== id);
  saveData();
  renderCalendar();
  renderReminders();
  showToast('Напоминание удалено');
}

/* =========================================
   NAVIGATION
========================================= */

function showPage(pageId) {
  document.querySelectorAll('.page').forEach(page => {
    page.classList.toggle('active', page.id === pageId);
  });
  document.querySelectorAll('[data-page]').forEach(button => {
    button.classList.toggle('active', button.dataset.page === pageId);
  });
}

/* =========================================
   EVENTS
========================================= */

function bindEvents() {
  $('addHabitBtn')?.addEventListener('click', () => openHabitDialog());
  $('habitForm')?.addEventListener('submit', saveHabitFromForm);

  $('addReminderBtn')?.addEventListener('click', () => openReminderDialog());
  $('reminderForm')?.addEventListener('submit', saveReminderFromForm);

  $('prevMonth')?.addEventListener('click', () => {
    calendarMonth.setMonth(calendarMonth.getMonth() - 1);
    renderCalendar();
  });
  $('nextMonth')?.addEventListener('click', () => {
    calendarMonth.setMonth(calendarMonth.getMonth() + 1);
    renderCalendar();
  });

  document.querySelectorAll('[data-page]').forEach(button => {
    button.addEventListener('click', () => showPage(button.dataset.page));
  });

  document.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target) return;

    if (target.dataset.toggleGroup !== undefined) {
      toggleGroup(target.dataset.toggleGroup);
      return;
    }

    if (target.dataset.toggleHabit) toggleHabit(target.dataset.toggleHabit);
    if (target.dataset.editHabit) openHabitDialog(target.dataset.editHabit);
    if (target.dataset.deleteHabit) deleteHabit(target.dataset.deleteHabit);

    if (target.dataset.toggleReminder) toggleReminder(target.dataset.toggleReminder);
    if (target.dataset.editReminder) openReminderDialog(target.dataset.editReminder);
    if (target.dataset.deleteReminder) deleteReminder(target.dataset.deleteReminder);

    if (target.dataset.calendarDay) {
      selectedDate = target.dataset.calendarDay;
      renderCalendar();
      renderReminders();
    }

    if (target.hasAttribute('data-close')) {
      const dialog = target.closest('dialog');
      if (dialog?.open) dialog.close();
    }
  });

  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  });
}

/* =========================================
   INIT
========================================= */

function startApp() {
  loadData();
  bindEvents();
  renderHabits();
  renderCalendar();
  renderReminders();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js')
      .catch(error => console.warn('Service worker:', error));
  }
}

document.addEventListener('DOMContentLoaded', startApp);
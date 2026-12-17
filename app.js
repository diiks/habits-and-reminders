'use strict';

/* =========================================
   HABITS & REMINDERS
   Local storage
========================================= */

const STORAGE_KEYS = {
  habits: 'habitsTracker.habits',
  reminders: 'habitsTracker.reminders'
};

const $ = (id) => document.getElementById(id);

let habits = [];
let reminders = [];
let editingHabitId = null;
let editingReminderId = null;
let toastTimer = null;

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

function shortDateRu(key) {
  return new Date(`${key}T12:00:00`).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short'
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
  } catch {
    habits = [];
    reminders = [];
  }
  if (!Array.isArray(habits)) habits = [];
  if (!Array.isArray(reminders)) reminders = [];
}

function saveData() {
  localStorage.setItem(STORAGE_KEYS.habits, JSON.stringify(habits));
  localStorage.setItem(STORAGE_KEYS.reminders, JSON.stringify(reminders));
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

/* =========================================
   HABITS
========================================= */

function isHabitDoneToday(habit) {
  return (habit.completedDates || []).includes(todayKey());
}

function habitStreak(habit) {
  const dates = new Set(habit.completedDates || []);
  let streak = 0;
  const cursor = new Date();
  // Если сегодня ещё не отмечено — считаем серию до вчера
  if (!dates.has(dateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (dates.has(dateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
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
  if (fill) {
    fill.style.width = total ? `${doneToday / total * 100}%` : '0%';
  }

  empty?.classList.toggle('hidden', total > 0);

  container.innerHTML = habits.map(habit => {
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
            ${done ? '✓' : ''}
          </button>
          <div class="habit-main">
            <strong>${escapeHTML(habit.name)}</strong>
            <small class="habit-done-label">${escapeHTML(streakLabel)}${habit.note ? ' · ' + escapeHTML(habit.note) : ''}</small>
          </div>
          <div class="habit-actions">
            <button class="row-icon-button" data-edit-habit="${habit.id}" type="button" aria-label="Изменить">✎</button>
            <button class="row-icon-button" data-delete-habit="${habit.id}" type="button" aria-label="Удалить">×</button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function pluralDays(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'день';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'дня';
  return 'дней';
}

function toggleHabit(id) {
  const habit = habits.find(item => item.id === id);
  if (!habit) return;
  habit.completedDates = habit.completedDates || [];
  const today = todayKey();
  const index = habit.completedDates.indexOf(today);
  if (index >= 0) {
    habit.completedDates.splice(index, 1);
    showToast('Отметка снята');
  } else {
    habit.completedDates.push(today);
    showToast('Привычка выполнена ✓');
  }
  saveData();
  renderHabits();
}

function openHabitDialog(id = null) {
  editingHabitId = id;
  const habit = id ? habits.find(item => item.id === id) : null;

  setText('habitModalTitle', habit ? 'Изменить привычку' : 'Новая привычка');
  $('habitForm')?.reset();
  if (habit) {
    setValue('inputHabitName', habit.name);
    setValue('inputHabitNote', habit.note || '');
  }
  openDialog('habitDialog');
}

function saveHabitFromForm(event) {
  event.preventDefault();
  const name = $('inputHabitName').value.trim();
  const note = $('inputHabitNote').value.trim();
  if (!name) {
    showToast('Введи название привычки');
    return;
  }

  if (editingHabitId) {
    const habit = habits.find(item => item.id === editingHabitId);
    if (habit) {
      habit.name = name;
      habit.note = note;
    }
  } else {
    habits.push({
      id: uid(),
      name,
      note,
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

function reminderStatus(reminder) {
  const today = todayKey();
  if (reminder.done) return 'done';
  if (reminder.date < today) return 'overdue';
  if (reminder.date === today) return 'today';
  return 'future';
}

function renderReminders() {
  const list = $('remindersList');
  const empty = $('remindersEmpty');
  const upcoming = $('upcomingReminders');
  if (!list) return;

  const sorted = [...reminders].sort((a, b) =>
    a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
  );

  const active = sorted.filter(item => !item.done);
  const done = sorted.filter(item => item.done);

  empty?.classList.toggle('hidden', sorted.length > 0);

  // Ближайшие (сегодня и в будущем, не выполненные)
  const upcomingItems = active
    .filter(item => item.date >= todayKey())
    .slice(0, 3);

  if (upcoming) {
    if (!upcomingItems.length) {
      upcoming.innerHTML = '<p class="form-hint">На сегодня и ближайшие дни напоминаний нет.</p>';
    } else {
      upcoming.innerHTML = upcomingItems.map(item => `
        <div class="upcoming-item">
          <div class="reminder-main">
            <strong>${escapeHTML(item.text)}</strong>
            <small>${item.date === todayKey() ? 'Сегодня' : formatDateRu(item.date)}</small>
          </div>
        </div>
      `).join('');
    }
  }

  const renderRow = (item) => {
    const status = reminderStatus(item);
    const dateLabel = item.date === todayKey()
      ? 'Сегодня'
      : formatDateRu(item.date);
    return `
      <article class="list-item reminder-card" data-reminder-id="${item.id}">
        <div class="reminder-row ${status}">
          <button class="habit-check ${item.done ? 'done' : ''}"
            data-toggle-reminder="${item.id}" type="button"
            aria-label="${item.done ? 'Снять отметку' : 'Отметить выполненным'}">
            ${item.done ? '✓' : ''}
          </button>
          <div class="reminder-main">
            <strong>${escapeHTML(item.text)}</strong>
            <small class="reminder-date">${escapeHTML(dateLabel)}</small>
          </div>
          <div class="reminder-actions">
            <button class="row-icon-button" data-edit-reminder="${item.id}" type="button" aria-label="Изменить">✎</button>
            <button class="row-icon-button" data-delete-reminder="${item.id}" type="button" aria-label="Удалить">×</button>
          </div>
        </div>
      </article>
    `;
  };

  list.innerHTML = [
    ...active.map(renderRow),
    ...done.map(renderRow)
  ].join('');
}

function toggleReminder(id) {
  const reminder = reminders.find(item => item.id === id);
  if (!reminder) return;
  reminder.done = !reminder.done;
  saveData();
  renderReminders();
  showToast(reminder.done ? 'Напоминание выполнено ✓' : 'Отметка снята');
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
    setValue('inputReminderDate', todayKey());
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
  saveData();
  closeDialog('reminderDialog');
  renderReminders();
  showToast('Напоминание сохранено');
}

function deleteReminder(id) {
  if (!confirm('Удалить напоминание?')) return;
  reminders = reminders.filter(item => item.id !== id);
  saveData();
  renderReminders();
  showToast('Напоминание удалено');
}

/* =========================================
   EXPORT / IMPORT
========================================= */

function exportData() {
  const data = {
    app: 'HABITS TRACKER',
    version: 1,
    exportedAt: new Date().toISOString(),
    habits,
    reminders
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `habits-backup-${todayKey()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Резервная копия создана');
}

function importData(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (!data || data.app !== 'HABITS TRACKER') {
        throw new Error('Неизвестный формат файла');
      }
      if (!Array.isArray(data.habits) || !Array.isArray(data.reminders)) {
        throw new Error('В файле отсутствуют нужные разделы');
      }
      if (!confirm('Импорт заменит текущие данные. Продолжить?')) return;
      habits = data.habits;
      reminders = data.reminders;
      saveData();
      renderHabits();
      renderReminders();
      showToast('Данные восстановлены');
    } catch (error) {
      showToast(error.message || 'Не удалось прочитать файл');
    }
  };
  reader.readAsText(file);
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
   HELPERS
========================================= */

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function setValue(id, value) {
  const el = $(id);
  if (el) el.value = value ?? '';
}

/* =========================================
   EVENTS
========================================= */

function bindEvents() {
  $('addHabitBtn')?.addEventListener('click', () => openHabitDialog());
  $('habitForm')?.addEventListener('submit', saveHabitFromForm);

  $('addReminderBtn')?.addEventListener('click', () => openReminderDialog());
  $('reminderForm')?.addEventListener('submit', saveReminderFromForm);

  $('settingsBtn')?.addEventListener('click', () => openDialog('settingsDialog'));
  $('exportBtn')?.addEventListener('click', exportData);
  $('importBtn')?.addEventListener('click', () => $('importFile')?.click());
  $('importFile')?.addEventListener('change', event => {
    importData(event.target.files?.[0]);
    event.target.value = '';
  });

  document.querySelectorAll('[data-page]').forEach(button => {
    button.addEventListener('click', () => showPage(button.dataset.page));
  });

  document.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target) return;

    if (target.dataset.toggleHabit) toggleHabit(target.dataset.toggleHabit);
    if (target.dataset.editHabit) openHabitDialog(target.dataset.editHabit);
    if (target.dataset.deleteHabit) deleteHabit(target.dataset.deleteHabit);

    if (target.dataset.toggleReminder) toggleReminder(target.dataset.toggleReminder);
    if (target.dataset.editReminder) openReminderDialog(target.dataset.editReminder);
    if (target.dataset.deleteReminder) deleteReminder(target.dataset.deleteReminder);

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
  renderReminders();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js')
      .catch(error => console.warn('Service worker:', error));
  }
}

document.addEventListener('DOMContentLoaded', startApp);
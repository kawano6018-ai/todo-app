'use strict';

// ===== State =====
const state = {
  todos: [],
  filter: 'all',
  nextId: 1,
  editingId: null,
  dragSrcIndex: null,
};

// ===== Persistence =====
function load() {
  try {
    const raw = localStorage.getItem('todos-v2');
    if (raw) {
      const { todos, nextId } = JSON.parse(raw);
      state.todos = todos ?? [];
      state.nextId = nextId ?? (state.todos.length ? Math.max(...state.todos.map(t => t.id)) + 1 : 1);
    }
  } catch {
    state.todos = [];
  }
}

function save() {
  localStorage.setItem('todos-v2', JSON.stringify({
    todos: state.todos,
    nextId: state.nextId,
  }));
}

// ===== DOM Refs =====
const form = document.getElementById('inputForm');
const input = document.getElementById('todoInput');
const list = document.getElementById('todoList');
const footer = document.getElementById('footer');
const countEl = document.getElementById('count');
const clearBtn = document.getElementById('clearBtn');
const themeToggle = document.getElementById('themeToggle');
const themeIcon = themeToggle.querySelector('.theme-icon');
const toastEl = document.getElementById('toast');

// ===== Toast =====
let toastTimer;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
}

// ===== Theme =====
function initTheme() {
  const saved = localStorage.getItem('theme') ?? 'light';
  applyTheme(saved);
}

function applyTheme(theme) {
  document.body.dataset.theme = theme;
  themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem('theme', theme);
}

themeToggle.addEventListener('click', () => {
  const next = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
});

// ===== Filtered Todos =====
function filtered() {
  if (state.filter === 'active') return state.todos.filter(t => !t.done);
  if (state.filter === 'completed') return state.todos.filter(t => t.done);
  return state.todos;
}

// ===== Render =====
function render() {
  const items = filtered();

  if (items.length === 0) {
    const msg = state.filter === 'completed' ? '完了済みのタスクはありません' :
                state.filter === 'active'    ? 'すべてのタスクが完了しています！' :
                                               'タスクを追加してみましょう';
    list.innerHTML = `
      <li class="empty-state visible">
        <span class="empty-icon">✅</span>
        <p>${msg}</p>
      </li>`;
  } else {
    list.innerHTML = '';
    items.forEach((todo, visualIndex) => {
      const realIndex = state.todos.indexOf(todo);
      list.appendChild(createItem(todo, realIndex, visualIndex));
    });
  }

  // Footer visibility
  const hasItems = state.todos.length > 0;
  footer.style.display = hasItems ? '' : 'none';

  // Count
  const activeCount = state.todos.filter(t => !t.done).length;
  countEl.textContent = `${activeCount} 件残り`;

  // Clear button
  const hasCompleted = state.todos.some(t => t.done);
  clearBtn.style.visibility = hasCompleted ? 'visible' : 'hidden';

  save();
}

// ===== Create Item Element =====
function createItem(todo, realIndex, visualIndex) {
  const li = document.createElement('li');
  li.className = `todo-item${todo.done ? ' done' : ''}`;
  li.dataset.id = todo.id;
  li.dataset.index = realIndex;
  li.draggable = true;

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'todo-checkbox';
  checkbox.checked = todo.done;
  checkbox.setAttribute('aria-label', `${todo.done ? '完了解除' : '完了'}: ${todo.text}`);

  checkbox.addEventListener('change', () => toggleTodo(todo.id, li));

  let textEl;
  if (state.editingId === todo.id) {
    textEl = document.createElement('input');
    textEl.type = 'text';
    textEl.className = 'edit-input';
    textEl.value = todo.text;
    textEl.setAttribute('aria-label', '編集');

    const commit = () => {
      const val = textEl.value.trim();
      if (val && val !== todo.text) {
        todo.text = val;
        showToast('タスクを更新しました');
      }
      state.editingId = null;
      render();
    };

    textEl.addEventListener('blur', commit);
    textEl.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); commit(); }
      if (e.key === 'Escape') { state.editingId = null; render(); }
    });

    setTimeout(() => {
      textEl.focus();
      textEl.select();
    }, 0);
  } else {
    textEl = document.createElement('span');
    textEl.className = 'todo-text';
    textEl.textContent = todo.text;
    textEl.addEventListener('dblclick', () => {
      if (!todo.done) {
        state.editingId = todo.id;
        render();
      }
    });
  }

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'delete-btn';
  deleteBtn.setAttribute('aria-label', '削除');
  deleteBtn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>`;
  deleteBtn.addEventListener('click', () => removeTodo(todo.id, li));

  // Drag events
  li.addEventListener('dragstart', e => {
    state.dragSrcIndex = realIndex;
    li.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });

  li.addEventListener('dragend', () => {
    li.classList.remove('dragging');
    document.querySelectorAll('.todo-item').forEach(el => el.classList.remove('drag-over'));
  });

  li.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    document.querySelectorAll('.todo-item').forEach(el => el.classList.remove('drag-over'));
    li.classList.add('drag-over');
  });

  li.addEventListener('drop', e => {
    e.preventDefault();
    const targetIndex = realIndex;
    if (state.dragSrcIndex !== null && state.dragSrcIndex !== targetIndex) {
      const moved = state.todos.splice(state.dragSrcIndex, 1)[0];
      state.todos.splice(targetIndex, 0, moved);
      state.dragSrcIndex = null;
      render();
    }
  });

  li.append(checkbox, textEl, deleteBtn);
  return li;
}

// ===== Actions =====
function addTodo(text) {
  const todo = { id: state.nextId++, text, done: false, created: Date.now() };
  state.todos.unshift(todo);
  render();

  const firstItem = list.querySelector('.todo-item');
  if (firstItem) firstItem.classList.add('new');
  showToast('タスクを追加しました');
}

function toggleTodo(id, li) {
  const todo = state.todos.find(t => t.id === id);
  if (!todo) return;
  todo.done = !todo.done;

  if (todo.done) {
    li.classList.add('completing');
    li.addEventListener('animationend', () => render(), { once: true });
  } else {
    render();
  }
}

function removeTodo(id, li) {
  li.classList.add('removing');
  li.addEventListener('animationend', () => {
    state.todos = state.todos.filter(t => t.id !== id);
    render();
  }, { once: true });
}

function clearCompleted() {
  const count = state.todos.filter(t => t.done).length;
  state.todos = state.todos.filter(t => !t.done);
  render();
  if (count > 0) showToast(`${count} 件削除しました`);
}

// ===== Event Listeners =====
form.addEventListener('submit', e => {
  e.preventDefault();
  const text = input.value.trim();
  if (text) {
    addTodo(text);
    input.value = '';
  }
});

clearBtn.addEventListener('click', clearCompleted);

document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    state.filter = btn.dataset.filter;
    state.editingId = null;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    render();
  });
});

// Keyboard shortcut: / to focus input
document.addEventListener('keydown', e => {
  if (e.key === '/' && document.activeElement !== input && document.activeElement.tagName !== 'INPUT') {
    e.preventDefault();
    input.focus();
  }
  if (e.key === 'Escape' && state.editingId !== null) {
    state.editingId = null;
    render();
  }
});

// ===== Init =====
initTheme();
load();
render();

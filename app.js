/**
 * TaskFlow Application Controller
 * Coordinates authentication state, filtering/sorting, CRUD modals,
 * drag-and-drop transitions, theme persistence, and real-time sync.
 */
(function (global) {
  'use strict';

  var PRIORITY_WEIGHT = { urgent: 4, high: 3, medium: 2, low: 1 };

  var state = {
    activeNav: 'board', // 'board' | 'list' | 'my-tasks' | 'team'
    search: '',
    statusFilter: 'all',
    priorityFilter: 'all',
    assigneeFilter: 'all',
    sortBy: 'due-asc',
    draftSubtasks: [],
    pendingDeleteId: null,
    activeDetailId: null,
    draggedTaskId: null
  };

  function getFilteredTasks() {
    var currentUser = global.TaskAuth.getCurrentUser();
    var tasks = global.TaskStore.getTasks();
    var q = state.search.trim().toLowerCase();

    var filtered = tasks.filter(function (task) {
      if (state.activeNav === 'my-tasks' && currentUser && task.assigneeId !== currentUser.id) {
        return false;
      }
      if (state.statusFilter !== 'all' && task.status !== state.statusFilter) {
        return false;
      }
      if (state.priorityFilter !== 'all' && task.priority !== state.priorityFilter) {
        return false;
      }
      if (state.assigneeFilter !== 'all' && task.assigneeId !== state.assigneeFilter) {
        return false;
      }
      if (q) {
        var haystack = [
          task.title,
          task.description,
          (task.tags || []).join(' ')
        ].join(' ').toLowerCase();
        if (haystack.indexOf(q) === -1) return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      if (state.sortBy === 'priority-desc') {
        return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      }
      if (state.sortBy === 'updated-desc') {
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
      return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
    });

    return filtered;
  }

  function renderWorkspace() {
    var currentUser = global.TaskAuth.getCurrentUser();
    if (!currentUser) {
      showAuthView();
      return;
    }

    document.getElementById('auth-view').classList.add('hidden');
    document.getElementById('app-view').classList.remove('hidden');

    var users = global.TaskStore.getUsers();
    var allTasks = global.TaskStore.getTasks();
    var filteredTasks = getFilteredTasks();
    var activities = global.TaskStore.getActivities();

    // Sidebar user card & RBAC UI state
    document.getElementById('sidebar-avatar').textContent = global.TaskUI.getInitials(currentUser.name);
    document.getElementById('sidebar-user-name').textContent = currentUser.name;
    var roleEl = document.getElementById('sidebar-user-role');
    roleEl.textContent = currentUser.role;
    roleEl.className = 'role-pill role-' + currentUser.role;

    var myCount = allTasks.filter(function (t) {
      return t.assigneeId === currentUser.id && t.status !== 'done';
    }).length;
    document.getElementById('my-tasks-badge').textContent = String(myCount);

    var canCreate = global.TaskAuth.canCreateTask(currentUser);
    document.getElementById('new-task-btn').classList.toggle('hidden', !canCreate);
    document.getElementById('readonly-banner').classList.toggle('hidden', canCreate);

    // Update page titles & active sections
    var titles = {
      board: ['Kanban Board', 'Track, drag, and update tasks across workflow stages'],
      list: ['Task List', 'Compact table view with inline status updates'],
      'my-tasks': ['Assigned to Me', 'Focus on tasks currently assigned to ' + currentUser.name],
      team: ['Team & Roles', 'Manage workspace members and role-based permissions']
    };
    var meta = titles[state.activeNav] || titles.board;
    document.getElementById('page-title').textContent = meta[0];
    document.getElementById('page-subtitle').textContent = meta[1];

    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === state.activeNav);
    });

    var isTeam = state.activeNav === 'team';
    document.getElementById('toolbar-section').classList.toggle('hidden', isTeam);
    document.getElementById('board-view').classList.toggle('hidden', state.activeNav !== 'board');
    document.getElementById('list-view').classList.toggle('hidden', state.activeNav !== 'list' && state.activeNav !== 'my-tasks');
    document.getElementById('team-view').classList.toggle('hidden', !isTeam);

    global.TaskUI.renderStats(allTasks);
    global.TaskUI.renderAssigneeDropdowns(users);
    global.TaskUI.renderActivityFeed(activities);

    if (state.activeNav === 'board') {
      global.TaskUI.renderKanbanBoard(filteredTasks, users, currentUser);
      bindBoardDragAndDrop();
    } else if (state.activeNav === 'list' || state.activeNav === 'my-tasks') {
      global.TaskUI.renderListView(filteredTasks, users, currentUser);
    } else if (state.activeNav === 'team') {
      global.TaskUI.renderTeamView(users, allTasks, currentUser);
    }

    // Refresh open detail modal if active
    if (state.activeDetailId) {
      var detailTask = global.TaskStore.getTaskById(state.activeDetailId);
      if (detailTask) {
        global.TaskUI.renderTaskDetail(detailTask, users, currentUser);
      } else {
        closeDetailModal();
      }
    }
  }

  function showAuthView() {
    document.getElementById('app-view').classList.add('hidden');
    document.getElementById('auth-view').classList.remove('hidden');
  }

  function showFormError(elementId, message) {
    var el = document.getElementById(elementId);
    if (!el) return;
    if (!message) {
      el.textContent = '';
      el.classList.add('hidden');
    } else {
      el.textContent = message;
      el.classList.remove('hidden');
    }
  }

  function openTaskModal(taskId) {
    var currentUser = global.TaskAuth.getCurrentUser();
    var modal = document.getElementById('task-modal');
    var users = global.TaskStore.getUsers();
    global.TaskUI.renderAssigneeDropdowns(users);
    showFormError('task-form-error', '');

    if (taskId) {
      var task = global.TaskStore.getTaskById(taskId);
      if (!task || !global.TaskAuth.canEditTask(currentUser, task)) {
        global.TaskUI.showToast('You do not have permission to edit this task.', 'error');
        return;
      }
      document.getElementById('task-modal-title').textContent = 'Edit Task';
      document.getElementById('task-id').value = task.id;
      document.getElementById('task-title').value = task.title;
      document.getElementById('task-description').value = task.description || '';
      document.getElementById('task-status').value = task.status;
      document.getElementById('task-priority').value = task.priority;
      document.getElementById('task-due-date').value = task.dueDate || '';
      document.getElementById('task-assignee').value = task.assigneeId || currentUser.id;
      document.getElementById('task-tags').value = (task.tags || []).join(', ');
      state.draftSubtasks = (task.subtasks || []).map(function (s) {
        return Object.assign({}, s);
      });
    } else {
      if (!global.TaskAuth.canCreateTask(currentUser)) {
        global.TaskUI.showToast('Viewers cannot create tasks.', 'error');
        return;
      }
      var defaultDue = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
      document.getElementById('task-modal-title').textContent = 'Create Task';
      document.getElementById('task-id').value = '';
      document.getElementById('task-form').reset();
      document.getElementById('task-due-date').value = defaultDue;
      document.getElementById('task-assignee').value = currentUser.id;
      state.draftSubtasks = [];
    }

    global.TaskUI.renderSubtasksEditor(state.draftSubtasks);
    modal.classList.remove('hidden');
    document.getElementById('task-title').focus();
  }

  function closeTaskModal() {
    document.getElementById('task-modal').classList.add('hidden');
  }

  function openDetailModal(taskId) {
    var task = global.TaskStore.getTaskById(taskId);
    if (!task) return;
    state.activeDetailId = taskId;
    var users = global.TaskStore.getUsers();
    var currentUser = global.TaskAuth.getCurrentUser();
    global.TaskUI.renderTaskDetail(task, users, currentUser);
    document.getElementById('detail-modal').classList.remove('hidden');
  }

  function closeDetailModal() {
    state.activeDetailId = null;
    document.getElementById('detail-modal').classList.add('hidden');
  }

  function openConfirmDelete(taskId) {
    var task = global.TaskStore.getTaskById(taskId);
    var currentUser = global.TaskAuth.getCurrentUser();
    if (!task || !global.TaskAuth.canDeleteTask(currentUser, task)) {
      global.TaskUI.showToast('You do not have permission to delete this task.', 'error');
      return;
    }
    state.pendingDeleteId = taskId;
    document.getElementById('confirm-message').textContent = 'Are you sure you want to permanently delete "' + task.title + '"?';
    document.getElementById('confirm-modal').classList.remove('hidden');
  }

  function closeConfirmDelete() {
    state.pendingDeleteId = null;
    document.getElementById('confirm-modal').classList.add('hidden');
  }

  function bindBoardDragAndDrop() {
    var cards = document.querySelectorAll('.task-card[draggable="true"]');
    var columns = document.querySelectorAll('.kanban-column');

    cards.forEach(function (card) {
      card.addEventListener('dragstart', function (e) {
        state.draggedTaskId = card.getAttribute('data-task-id');
        card.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', state.draggedTaskId);
        }
      });

      card.addEventListener('dragend', function () {
        card.classList.remove('dragging');
        state.draggedTaskId = null;
        columns.forEach(function (c) { c.classList.remove('drag-over'); });
      });
    });

    columns.forEach(function (col) {
      col.addEventListener('dragover', function (e) {
        e.preventDefault();
        col.classList.add('drag-over');
      });

      col.addEventListener('dragleave', function () {
        col.classList.remove('drag-over');
      });

      col.addEventListener('drop', function (e) {
        e.preventDefault();
        col.classList.remove('drag-over');
        var taskId = state.draggedTaskId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
        var nextStatus = col.getAttribute('data-status');
        if (!taskId || !nextStatus) return;

        var currentUser = global.TaskAuth.getCurrentUser();
        var existing = global.TaskStore.getTaskById(taskId);
        if (!existing || existing.status === nextStatus) return;

        try {
          var updated = global.TaskStore.updateTask(taskId, { status: nextStatus }, currentUser);
          global.TaskRealtime.broadcast('task_updated', currentUser.name + ' moved "' + updated.title + '" to ' + global.TaskUI.STATUS_LABELS[nextStatus]);
          renderWorkspace();
          global.TaskUI.showToast('Moved to ' + global.TaskUI.STATUS_LABELS[nextStatus], 'success');
        } catch (err) {
          global.TaskUI.showToast(err.message, 'error');
        }
      });
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(global.TaskStore.STORAGE_KEYS.THEME, theme);
    var isDark = theme === 'dark';
    document.getElementById('theme-icon-sun').classList.toggle('hidden', !isDark);
    document.getElementById('theme-icon-moon').classList.toggle('hidden', isDark);
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.add('hidden');
  }

  function bindEvents() {
    // Auth Tabs
    document.getElementById('tab-login').addEventListener('click', function () {
      this.classList.add('active');
      document.getElementById('tab-register').classList.remove('active');
      document.getElementById('login-form').classList.remove('hidden');
      document.getElementById('register-form').classList.add('hidden');
    });

    document.getElementById('tab-register').addEventListener('click', function () {
      this.classList.add('active');
      document.getElementById('tab-login').classList.remove('active');
      document.getElementById('register-form').classList.remove('hidden');
      document.getElementById('login-form').classList.add('hidden');
    });

    // Demo Sign-In
    document.querySelectorAll('.btn-demo').forEach(function (btn) {
      btn.addEventListener('click', function () {
        try {
          var email = btn.getAttribute('data-demo-email');
          var user = global.TaskAuth.loginDemo(email);
          global.TaskRealtime.broadcast('user_signin', user.name + ' joined the workspace');
          renderWorkspace();
          global.TaskUI.showToast('Signed in as ' + user.name + ' (' + user.role + ')', 'success');
        } catch (err) {
          showFormError('login-error', err.message);
        }
      });
    });

    // Login Form
    document.getElementById('login-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      showFormError('login-error', '');
      try {
        var email = document.getElementById('login-email').value;
        var password = document.getElementById('login-password').value;
        var user = await global.TaskAuth.login(email, password);
        global.TaskRealtime.broadcast('user_signin', user.name + ' signed in');
        renderWorkspace();
        global.TaskUI.showToast('Welcome back, ' + user.name + '!', 'success');
      } catch (err) {
        showFormError('login-error', err.message);
      }
    });

    // Register Form
    document.getElementById('register-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      showFormError('register-error', '');
      try {
        var user = await global.TaskAuth.register({
          name: document.getElementById('register-name').value,
          email: document.getElementById('register-email').value,
          password: document.getElementById('register-password').value,
          role: document.getElementById('register-role').value
        });
        global.TaskRealtime.broadcast('user_registered', user.name + ' joined as ' + user.role);
        renderWorkspace();
        global.TaskUI.showToast('Account created! Welcome, ' + user.name + '.', 'success');
      } catch (err) {
        showFormError('register-error', err.message);
      }
    });

    // Logout
    document.getElementById('logout-btn').addEventListener('click', function () {
      global.TaskAuth.logout();
      closeMobileSidebar();
      showAuthView();
      global.TaskUI.showToast('You have signed out.', 'info');
    });

    // Navigation
    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeNav = btn.getAttribute('data-nav');
        closeMobileSidebar();
        renderWorkspace();
      });
    });

    // Mobile Sidebar Toggle
    document.getElementById('open-sidebar-btn').addEventListener('click', function () {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebar-backdrop').classList.remove('hidden');
    });
    document.getElementById('close-sidebar-btn').addEventListener('click', closeMobileSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

    // Theme Toggle
    document.getElementById('theme-toggle-btn').addEventListener('click', function () {
      var current = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(current === 'light' ? 'dark' : 'light');
    });

    // Activity Drawer
    function toggleActivityDrawer(forceOpen) {
      var drawer = document.getElementById('activity-drawer');
      if (forceOpen === true) drawer.classList.remove('hidden');
      else if (forceOpen === false) drawer.classList.add('hidden');
      else drawer.classList.toggle('hidden');
    }
    document.getElementById('toggle-activity-btn').addEventListener('click', function () {
      closeMobileSidebar();
      toggleActivityDrawer();
    });
    document.getElementById('open-activity-top-btn').addEventListener('click', function () {
      toggleActivityDrawer();
    });
    document.getElementById('close-activity-btn').addEventListener('click', function () {
      toggleActivityDrawer(false);
    });

    // Simulate Real-Time Update
    document.getElementById('simulate-event-btn').addEventListener('click', function () {
      var summary = global.TaskRealtime.simulateIncomingUpdate();
      if (summary) {
        renderWorkspace();
        global.TaskUI.showToast('Live update: ' + summary, 'info');
      }
    });

    // Search, Filters, Sorting
    document.getElementById('search-input').addEventListener('input', function (e) {
      state.search = e.target.value;
      renderWorkspace();
    });
    document.getElementById('filter-status').addEventListener('change', function (e) {
      state.statusFilter = e.target.value;
      renderWorkspace();
    });
    document.getElementById('filter-priority').addEventListener('change', function (e) {
      state.priorityFilter = e.target.value;
      renderWorkspace();
    });
    document.getElementById('filter-assignee').addEventListener('change', function (e) {
      state.assigneeFilter = e.target.value;
      renderWorkspace();
    });
    document.getElementById('sort-by').addEventListener('change', function (e) {
      state.sortBy = e.target.value;
      renderWorkspace();
    });
    document.getElementById('clear-filters-btn').addEventListener('click', function () {
      state.search = '';
      state.statusFilter = 'all';
      state.priorityFilter = 'all';
      state.assigneeFilter = 'all';
      state.sortBy = 'due-asc';
      document.getElementById('search-input').value = '';
      document.getElementById('filter-status').value = 'all';
      document.getElementById('filter-priority').value = 'all';
      document.getElementById('filter-assignee').value = 'all';
      document.getElementById('sort-by').value = 'due-asc';
      renderWorkspace();
    });

    // New Task Modal Triggers
    document.getElementById('new-task-btn').addEventListener('click', function () {
      openTaskModal(null);
    });
    document.getElementById('close-task-modal-btn').addEventListener('click', closeTaskModal);
    document.getElementById('cancel-task-modal-btn').addEventListener('click', closeTaskModal);

    // Draft Subtasks inside Task Form
    document.getElementById('add-subtask-btn').addEventListener('click', function () {
      var input = document.getElementById('new-subtask-input');
      var title = input.value.trim();
      if (!title) return;
      state.draftSubtasks.push({
        id: global.TaskStore.generateId('sub'),
        title: title,
        done: false
      });
      input.value = '';
      global.TaskUI.renderSubtasksEditor(state.draftSubtasks);
    });

    document.getElementById('new-subtask-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('add-subtask-btn').click();
      }
    });

    document.getElementById('subtasks-editor').addEventListener('click', function (e) {
      var removeIdx = e.target.getAttribute('data-subtask-remove');
      if (removeIdx !== null) {
        state.draftSubtasks.splice(Number(removeIdx), 1);
        global.TaskUI.renderSubtasksEditor(state.draftSubtasks);
      }
    });

    document.getElementById('subtasks-editor').addEventListener('change', function (e) {
      var toggleIdx = e.target.getAttribute('data-subtask-toggle');
      if (toggleIdx !== null) {
        var idx = Number(toggleIdx);
        if (state.draftSubtasks[idx]) {
          state.draftSubtasks[idx].done = Boolean(e.target.checked);
          global.TaskUI.renderSubtasksEditor(state.draftSubtasks);
        }
      }
    });

    // Save Task Form (Create or Update)
    document.getElementById('task-form').addEventListener('submit', function (e) {
      e.preventDefault();
      showFormError('task-form-error', '');
      var currentUser = global.TaskAuth.getCurrentUser();
      var taskId = document.getElementById('task-id').value;
      var tagsRaw = document.getElementById('task-tags').value;
      var tags = tagsRaw
        .split(',')
        .map(function (t) { return t.trim().toLowerCase(); })
        .filter(Boolean);

      var payload = {
        title: document.getElementById('task-title').value,
        description: document.getElementById('task-description').value,
        status: document.getElementById('task-status').value,
        priority: document.getElementById('task-priority').value,
        dueDate: document.getElementById('task-due-date').value,
        assigneeId: document.getElementById('task-assignee').value,
        tags: tags,
        subtasks: state.draftSubtasks
      };

      try {
        if (taskId) {
          var updated = global.TaskStore.updateTask(taskId, payload, currentUser);
          global.TaskRealtime.broadcast('task_updated', currentUser.name + ' updated "' + updated.title + '"');
          global.TaskUI.showToast('Task updated.', 'success');
        } else {
          var created = global.TaskStore.createTask(payload, currentUser);
          global.TaskRealtime.broadcast('task_created', currentUser.name + ' created "' + created.title + '"');
          global.TaskUI.showToast('Task created!', 'success');
        }
        closeTaskModal();
        renderWorkspace();
      } catch (err) {
        showFormError('task-form-error', err.message);
      }
    });

    // Delegated Board & List Card Actions
    document.querySelector('.workspace-content').addEventListener('click', function (e) {
      var actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        var action = actionBtn.getAttribute('data-action');
        var taskId = actionBtn.getAttribute('data-task-id');
        if (action === 'edit') {
          e.stopPropagation();
          openTaskModal(taskId);
          return;
        }
        if (action === 'delete') {
          e.stopPropagation();
          openConfirmDelete(taskId);
          return;
        }
        if (action === 'open-detail') {
          openDetailModal(taskId);
          return;
        }
      }

      var card = e.target.closest('.task-card');
      if (card) {
        openDetailModal(card.getAttribute('data-task-id'));
      }
    });

    document.querySelector('.workspace-content').addEventListener('change', function (e) {
      var target = e.target;
      var action = target.getAttribute('data-action');
      var currentUser = global.TaskAuth.getCurrentUser();

      if (action === 'inline-status') {
        var taskId = target.getAttribute('data-task-id');
        try {
          var updated = global.TaskStore.updateTask(taskId, { status: target.value }, currentUser);
          global.TaskRealtime.broadcast('task_updated', currentUser.name + ' updated "' + updated.title + '"');
          renderWorkspace();
          global.TaskUI.showToast('Status updated.', 'success');
        } catch (err) {
          global.TaskUI.showToast(err.message, 'error');
          renderWorkspace();
        }
      }

      if (action === 'change-role') {
        var userId = target.getAttribute('data-user-id');
        try {
          var changedUser = global.TaskStore.updateUserRole(userId, target.value, currentUser);
          global.TaskRealtime.broadcast('role_updated', changedUser.name + ' is now ' + changedUser.role);
          renderWorkspace();
          global.TaskUI.showToast('Updated role for ' + changedUser.name + '.', 'success');
        } catch (err) {
          global.TaskUI.showToast(err.message, 'error');
          renderWorkspace();
        }
      }
    });

    // Detail Modal Events
    document.getElementById('close-detail-btn').addEventListener('click', closeDetailModal);
    document.getElementById('detail-modal').addEventListener('click', function (e) {
      if (e.target.id === 'detail-modal' || e.target.getAttribute('data-detail-close')) {
        closeDetailModal();
        return;
      }
      var editId = e.target.getAttribute('data-detail-edit');
      if (editId) {
        closeDetailModal();
        openTaskModal(editId);
        return;
      }
      var deleteId = e.target.getAttribute('data-detail-delete');
      if (deleteId) {
        closeDetailModal();
        openConfirmDelete(deleteId);
      }
    });

    document.getElementById('detail-modal').addEventListener('change', function (e) {
      var subtaskId = e.target.getAttribute('data-detail-subtask');
      if (!subtaskId) return;
      var taskId = e.target.getAttribute('data-task-id');
      var currentUser = global.TaskAuth.getCurrentUser();
      try {
        var updated = global.TaskStore.toggleSubtask(taskId, subtaskId, currentUser);
        global.TaskRealtime.broadcast('task_updated', currentUser.name + ' updated checklist on "' + updated.title + '"');
        renderWorkspace();
      } catch (err) {
        global.TaskUI.showToast(err.message, 'error');
        renderWorkspace();
      }
    });

    document.getElementById('detail-modal').addEventListener('submit', function (e) {
      if (e.target.id !== 'detail-comment-form') return;
      e.preventDefault();
      var taskId = e.target.getAttribute('data-task-id');
      var input = document.getElementById('detail-comment-input');
      var currentUser = global.TaskAuth.getCurrentUser();
      try {
        var updated = global.TaskStore.addComment(taskId, input.value, currentUser);
        input.value = '';
        global.TaskRealtime.broadcast('comment_added', currentUser.name + ' commented on "' + updated.title + '"');
        renderWorkspace();
      } catch (err) {
        global.TaskUI.showToast(err.message, 'error');
      }
    });

    // Delete Confirmation Modal
    document.getElementById('close-confirm-btn').addEventListener('click', closeConfirmDelete);
    document.getElementById('cancel-confirm-btn').addEventListener('click', closeConfirmDelete);
    document.getElementById('accept-confirm-btn').addEventListener('click', function () {
      if (!state.pendingDeleteId) return;
      var currentUser = global.TaskAuth.getCurrentUser();
      try {
        var removed = global.TaskStore.deleteTask(state.pendingDeleteId, currentUser);
        global.TaskRealtime.broadcast('task_deleted', currentUser.name + ' deleted "' + removed.title + '"');
        closeConfirmDelete();
        renderWorkspace();
        global.TaskUI.showToast('Task deleted.', 'success');
      } catch (err) {
        closeConfirmDelete();
        global.TaskUI.showToast(err.message, 'error');
      }
    });

    // Escape Key Closes Modals
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeTaskModal();
        closeDetailModal();
        closeConfirmDelete();
      }
    });
  }

  async function bootstrap() {
    var savedTheme = localStorage.getItem(global.TaskStore.STORAGE_KEYS.THEME) || 'light';
    applyTheme(savedTheme);

    await global.TaskStore.seedIfEmpty();
    bindEvents();

    global.TaskRealtime.init(function (payload) {
      if (global.TaskAuth.getCurrentUser()) {
        renderWorkspace();
        if (payload && payload.summary) {
          global.TaskUI.showToast('Sync: ' + payload.summary, 'info');
        }
      }
    });

    if (global.TaskAuth.getCurrentUser()) {
      renderWorkspace();
    } else {
      showAuthView();
    }
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);

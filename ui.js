/**
 * TaskFlow UI Rendering Helpers
 * All user-provided strings are sanitized through escapeHtml to prevent XSS.
 */
(function (global) {
  'use strict';

  var STATUS_META = [
    { key: 'todo', label: 'To Do', dotClass: 'dot-todo' },
    { key: 'in-progress', label: 'In Progress', dotClass: 'dot-in-progress' },
    { key: 'review', label: 'In Review', dotClass: 'dot-review' },
    { key: 'done', label: 'Done', dotClass: 'dot-done' }
  ];

  var PRIORITY_LABELS = {
    urgent: 'Urgent',
    high: 'High',
    medium: 'Medium',
    low: 'Low'
  };

  var STATUS_LABELS = {
    todo: 'To Do',
    'in-progress': 'In Progress',
    review: 'In Review',
    done: 'Done'
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(name) {
    var parts = String(name || '?').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function isOverdue(task) {
    if (!task.dueDate || task.status === 'done') return false;
    var today = new Date();
    var yyyy = today.getFullYear();
    var mm = String(today.getMonth() + 1).padStart(2, '0');
    var dd = String(today.getDate()).padStart(2, '0');
    var todayStr = yyyy + '-' + mm + '-' + dd;
    return task.dueDate < todayStr;
  }

  function formatDateShort(dateStr) {
    if (!dateStr) return 'No due date';
    var parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function formatRelativeTime(isoStr) {
    if (!isoStr) return '';
    var diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoStr).getTime()) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return Math.floor(diffSec / 60) + 'm ago';
    if (diffSec < 86400) return Math.floor(diffSec / 3600) + 'h ago';
    return Math.floor(diffSec / 86400) + 'd ago';
  }

  function getSubtaskStats(task) {
    var list = task.subtasks || [];
    var done = list.filter(function (s) { return s.done; }).length;
    var pct = list.length ? Math.round((done / list.length) * 100) : 0;
    return { total: list.length, done: done, pct: pct };
  }

  function showToast(message, type) {
    var container = document.getElementById('toast-container');
    if (!container) return;

    var toast = document.createElement('div');
    toast.className = 'toast toast-' + (type || 'info');
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(function () {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 220);
    }, 3200);
  }

  function renderStats(allTasks) {
    var total = allTasks.length;
    var progress = allTasks.filter(function (t) { return t.status === 'in-progress' || t.status === 'review'; }).length;
    var done = allTasks.filter(function (t) { return t.status === 'done'; }).length;
    var overdue = allTasks.filter(isOverdue).length;

    document.getElementById('stat-total').textContent = String(total);
    document.getElementById('stat-progress').textContent = String(progress);
    document.getElementById('stat-done').textContent = String(done);
    document.getElementById('stat-overdue').textContent = String(overdue);
  }

  function renderAssigneeDropdowns(users) {
    var filterSelect = document.getElementById('filter-assignee');
    var taskAssigneeSelect = document.getElementById('task-assignee');

    var currentFilterVal = filterSelect.value || 'all';
    filterSelect.innerHTML = '<option value="all">All Assignees</option>' +
      users.map(function (u) {
        return '<option value="' + escapeHtml(u.id) + '">' + escapeHtml(u.name) + '</option>';
      }).join('');
    if (users.some(function (u) { return u.id === currentFilterVal; })) {
      filterSelect.value = currentFilterVal;
    }

    var currentFormVal = taskAssigneeSelect.value;
    taskAssigneeSelect.innerHTML = users.map(function (u) {
      return '<option value="' + escapeHtml(u.id) + '">' + escapeHtml(u.name) + ' (' + escapeHtml(u.role) + ')</option>';
    }).join('');
    if (currentFormVal && users.some(function (u) { return u.id === currentFormVal; })) {
      taskAssigneeSelect.value = currentFormVal;
    }
  }

  function renderKanbanBoard(tasks, users, currentUser) {
    var board = document.getElementById('board-view');
    var userMap = {};
    users.forEach(function (u) { userMap[u.id] = u; });

    board.innerHTML = STATUS_META.map(function (col) {
      var colTasks = tasks.filter(function (t) { return t.status === col.key; });

      var cardsHtml = colTasks.length
        ? colTasks.map(function (task) {
          var assignee = userMap[task.assigneeId];
          var assigneeName = assignee ? assignee.name : 'Unassigned';
          var canEdit = global.TaskAuth.canEditTask(currentUser, task);
          var canDelete = global.TaskAuth.canDeleteTask(currentUser, task);
          var overdue = isOverdue(task);
          var subStats = getSubtaskStats(task);

          var tagsHtml = (task.tags || []).slice(0, 3).map(function (tag) {
            return '<span class="tag-chip">#' + escapeHtml(tag) + '</span>';
          }).join('');

          var progressHtml = subStats.total > 0
            ? '<div class="progress-row">' +
                '<div class="progress-bar"><div class="progress-fill" style="width:' + subStats.pct + '%"></div></div>' +
                '<span>' + subStats.done + '/' + subStats.total + '</span>' +
              '</div>'
            : '';

          return (
            '<article class="task-card" data-task-id="' + escapeHtml(task.id) + '" draggable="' + (canEdit ? 'true' : 'false') + '">' +
              '<div class="task-card-top">' +
                '<span class="priority-pill priority-' + escapeHtml(task.priority) + '">' + escapeHtml(PRIORITY_LABELS[task.priority] || task.priority) + '</span>' +
                '<div class="task-card-actions">' +
                  (canEdit ? '<button type="button" class="card-icon-btn" data-action="edit" data-task-id="' + escapeHtml(task.id) + '" title="Edit task" aria-label="Edit task"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>' : '') +
                  (canDelete ? '<button type="button" class="card-icon-btn danger" data-action="delete" data-task-id="' + escapeHtml(task.id) + '" title="Delete task" aria-label="Delete task"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg></button>' : '') +
                '</div>' +
              '</div>' +
              '<h3 class="task-card-title">' + escapeHtml(task.title) + '</h3>' +
              (task.description ? '<p class="task-card-desc">' + escapeHtml(task.description) + '</p>' : '') +
              (tagsHtml ? '<div class="task-tags">' + tagsHtml + '</div>' : '') +
              progressHtml +
              '<div class="task-card-footer">' +
                '<span class="due-chip ' + (overdue ? 'overdue' : '') + '">' +
                  (overdue ? 'Overdue · ' : '') + escapeHtml(formatDateShort(task.dueDate)) +
                '</span>' +
                '<span class="assignee-chip">' +
                  '<span class="avatar avatar-sm">' + escapeHtml(getInitials(assigneeName)) + '</span>' +
                  '<span>' + escapeHtml(assigneeName.split(' ')[0]) + '</span>' +
                '</span>' +
              '</div>' +
            '</article>'
          );
        }).join('')
        : '<div class="column-empty">No tasks in ' + escapeHtml(col.label) + '</div>';

      return (
        '<div class="kanban-column" data-status="' + escapeHtml(col.key) + '">' +
          '<div class="column-header">' +
            '<div class="column-title-wrap">' +
              '<span class="column-dot ' + col.dotClass + '"></span>' +
              '<h2 class="column-title">' + escapeHtml(col.label) + '</h2>' +
            '</div>' +
            '<span class="column-count">' + colTasks.length + '</span>' +
          '</div>' +
          '<div class="column-cards">' + cardsHtml + '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderListView(tasks, users, currentUser) {
    var tbody = document.getElementById('task-table-body');
    var emptyState = document.getElementById('list-empty-state');
    var userMap = {};
    users.forEach(function (u) { userMap[u.id] = u; });

    if (!tasks.length) {
      tbody.innerHTML = '';
      emptyState.classList.remove('hidden');
      return;
    }

    emptyState.classList.add('hidden');
    tbody.innerHTML = tasks.map(function (task) {
      var assignee = userMap[task.assigneeId];
      var assigneeName = assignee ? assignee.name : 'Unassigned';
      var canEdit = global.TaskAuth.canEditTask(currentUser, task);
      var canDelete = global.TaskAuth.canDeleteTask(currentUser, task);
      var overdue = isOverdue(task);
      var subStats = getSubtaskStats(task);

      var statusCell = canEdit
        ? '<select class="table-inline-select" data-action="inline-status" data-task-id="' + escapeHtml(task.id) + '">' +
            STATUS_META.map(function (s) {
              return '<option value="' + s.key + '"' + (task.status === s.key ? ' selected' : '') + '>' + s.label + '</option>';
            }).join('') +
          '</select>'
        : '<span class="status-pill status-' + escapeHtml(task.status) + '">' + escapeHtml(STATUS_LABELS[task.status] || task.status) + '</span>';

      return (
        '<tr>' +
          '<td>' +
            '<div class="table-task-title" data-action="open-detail" data-task-id="' + escapeHtml(task.id) + '">' + escapeHtml(task.title) + '</div>' +
          '</td>' +
          '<td>' + statusCell + '</td>' +
          '<td><span class="priority-pill priority-' + escapeHtml(task.priority) + '">' + escapeHtml(PRIORITY_LABELS[task.priority] || task.priority) + '</span></td>' +
          '<td>' +
            '<span class="assignee-chip">' +
              '<span class="avatar avatar-sm">' + escapeHtml(getInitials(assigneeName)) + '</span>' +
              '<span>' + escapeHtml(assigneeName) + '</span>' +
            '</span>' +
          '</td>' +
          '<td><span class="due-chip ' + (overdue ? 'overdue' : '') + '">' + (overdue ? 'Overdue · ' : '') + escapeHtml(formatDateShort(task.dueDate)) + '</span></td>' +
          '<td>' + (subStats.total ? subStats.done + '/' + subStats.total + ' (' + subStats.pct + '%)' : '—') + '</td>' +
          '<td class="text-right">' +
            '<div class="task-card-actions" style="justify-content:flex-end;">' +
              '<button type="button" class="btn btn-ghost btn-sm" data-action="open-detail" data-task-id="' + escapeHtml(task.id) + '">View</button>' +
              (canEdit ? '<button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-task-id="' + escapeHtml(task.id) + '">Edit</button>' : '') +
              (canDelete ? '<button type="button" class="btn btn-ghost btn-sm text-danger" data-action="delete" data-task-id="' + escapeHtml(task.id) + '">Delete</button>' : '') +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderTeamView(users, tasks, currentUser) {
    var grid = document.getElementById('team-grid');
    var canManage = global.TaskAuth.canManageRoles(currentUser);

    grid.innerHTML = users.map(function (member) {
      var assignedCount = tasks.filter(function (t) { return t.assigneeId === member.id; }).length;
      var roleControl = canManage
        ? '<select class="table-inline-select" data-action="change-role" data-user-id="' + escapeHtml(member.id) + '" aria-label="Change role for ' + escapeHtml(member.name) + '">' +
            '<option value="admin"' + (member.role === 'admin' ? ' selected' : '') + '>Admin</option>' +
            '<option value="member"' + (member.role === 'member' ? ' selected' : '') + '>Member</option>' +
            '<option value="viewer"' + (member.role === 'viewer' ? ' selected' : '') + '>Viewer</option>' +
          '</select>'
        : '<span class="role-pill role-' + escapeHtml(member.role) + '">' + escapeHtml(member.role) + '</span>';

      return (
        '<article class="team-member-card">' +
          '<div class="team-member-top">' +
            '<div class="avatar">' + escapeHtml(getInitials(member.name)) + '</div>' +
            '<div class="team-member-info">' +
              '<h3>' + escapeHtml(member.name) + (member.id === currentUser.id ? ' (You)' : '') + '</h3>' +
              '<p>' + escapeHtml(member.email) + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="team-member-footer">' +
            '<span>' + assignedCount + ' assigned task' + (assignedCount === 1 ? '' : 's') + '</span>' +
            roleControl +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  function renderActivityFeed(activities) {
    var list = document.getElementById('activity-list');
    if (!activities.length) {
      list.innerHTML = '<li class="activity-item">No recent workspace activity yet.</li>';
      return;
    }

    list.innerHTML = activities.map(function (item) {
      return (
        '<li class="activity-item">' +
          '<div><strong>' + escapeHtml(item.actorName) + '</strong> ' + escapeHtml(item.message) + '</div>' +
          '<span class="activity-time">' + escapeHtml(formatRelativeTime(item.createdAt)) + '</span>' +
        '</li>'
      );
    }).join('');
  }

  function renderSubtasksEditor(subtasks) {
    var container = document.getElementById('subtasks-editor');
    if (!subtasks.length) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = subtasks.map(function (st, idx) {
      return (
        '<div class="subtask-item ' + (st.done ? 'completed' : '') + '">' +
          '<label>' +
            '<input type="checkbox" data-subtask-toggle="' + idx + '"' + (st.done ? ' checked' : '') + ' />' +
            '<span>' + escapeHtml(st.title) + '</span>' +
          '</label>' +
          '<button type="button" class="card-icon-btn danger" data-subtask-remove="' + idx + '" aria-label="Remove subtask">&times;</button>' +
        '</div>'
      );
    }).join('');
  }

  function renderTaskDetail(task, users, currentUser) {
    var badgesEl = document.getElementById('detail-badges');
    var bodyEl = document.getElementById('detail-body');
    var footerEl = document.getElementById('detail-footer');

    var assignee = users.find(function (u) { return u.id === task.assigneeId; });
    var creator = users.find(function (u) { return u.id === task.createdBy; });
    var canEdit = global.TaskAuth.canEditTask(currentUser, task);
    var canDelete = global.TaskAuth.canDeleteTask(currentUser, task);
    var overdue = isOverdue(task);

    badgesEl.innerHTML =
      '<span class="status-pill status-' + escapeHtml(task.status) + '">' + escapeHtml(STATUS_LABELS[task.status] || task.status) + '</span>' +
      '<span class="priority-pill priority-' + escapeHtml(task.priority) + '">' + escapeHtml(PRIORITY_LABELS[task.priority] || task.priority) + '</span>' +
      (overdue ? '<span class="priority-pill priority-urgent">Overdue</span>' : '');

    var subtasksHtml = (task.subtasks || []).length
      ? (task.subtasks || []).map(function (st) {
        return (
          '<div class="subtask-item ' + (st.done ? 'completed' : '') + '">' +
            '<label>' +
              '<input type="checkbox" data-detail-subtask="' + escapeHtml(st.id) + '" data-task-id="' + escapeHtml(task.id) + '"' + (st.done ? ' checked' : '') + (canEdit ? '' : ' disabled') + ' />' +
              '<span>' + escapeHtml(st.title) + '</span>' +
            '</label>' +
          '</div>'
        );
      }).join('')
      : '<p class="form-helper" style="margin:0;">No subtasks attached.</p>';

    var commentsHtml = (task.comments || []).length
      ? (task.comments || []).map(function (c) {
        return (
          '<div class="comment-card">' +
            '<div class="comment-head"><strong>' + escapeHtml(c.authorName) + '</strong><span>' + escapeHtml(formatRelativeTime(c.createdAt)) + '</span></div>' +
            '<div>' + escapeHtml(c.text) + '</div>' +
          '</div>'
        );
      }).join('')
      : '<p class="form-helper" style="margin:0 0 8px;">No comments yet. Start the discussion below.</p>';

    var tagsHtml = (task.tags || []).length
      ? '<div class="task-tags" style="margin-bottom:14px;">' + task.tags.map(function (t) {
        return '<span class="tag-chip">#' + escapeHtml(t) + '</span>';
      }).join('') + '</div>'
      : '';

    bodyEl.innerHTML =
      '<h2 id="detail-title" class="detail-title">' + escapeHtml(task.title) + '</h2>' +
      tagsHtml +
      '<p class="detail-desc">' + escapeHtml(task.description || 'No description provided.') + '</p>' +
      '<div class="detail-meta-grid">' +
        '<div class="detail-meta-item"><span>Assignee</span><strong>' + escapeHtml(assignee ? assignee.name : 'Unassigned') + '</strong></div>' +
        '<div class="detail-meta-item"><span>Created By</span><strong>' + escapeHtml(creator ? creator.name : 'System') + '</strong></div>' +
        '<div class="detail-meta-item"><span>Due Date</span><strong class="' + (overdue ? 'text-danger' : '') + '">' + escapeHtml(formatDateShort(task.dueDate)) + '</strong></div>' +
        '<div class="detail-meta-item"><span>Last Updated</span><strong>' + escapeHtml(formatRelativeTime(task.updatedAt)) + '</strong></div>' +
      '</div>' +
      '<h3 class="detail-section-title">Subtasks</h3>' +
      '<div class="subtasks-editor">' + subtasksHtml + '</div>' +
      '<h3 class="detail-section-title">Comments (' + (task.comments || []).length + ')</h3>' +
      '<div class="comments-list">' + commentsHtml + '</div>' +
      '<form id="detail-comment-form" class="comment-form" data-task-id="' + escapeHtml(task.id) + '">' +
        '<input type="text" id="detail-comment-input" placeholder="Write a status update or comment..." required />' +
        '<button type="submit" class="btn btn-primary btn-sm">Post</button>' +
      '</form>';

    footerEl.innerHTML =
      (canDelete ? '<button type="button" class="btn btn-danger" data-detail-delete="' + escapeHtml(task.id) + '">Delete</button>' : '') +
      (canEdit ? '<button type="button" class="btn btn-primary" data-detail-edit="' + escapeHtml(task.id) + '">Edit Task</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-detail-close="true">Close</button>';
  }

  global.TaskUI = {
    STATUS_LABELS: STATUS_LABELS,
    getInitials: getInitials,
    isOverdue: isOverdue,
    showToast: showToast,
    renderStats: renderStats,
    renderAssigneeDropdowns: renderAssigneeDropdowns,
    renderKanbanBoard: renderKanbanBoard,
    renderListView: renderListView,
    renderTeamView: renderTeamView,
    renderActivityFeed: renderActivityFeed,
    renderSubtasksEditor: renderSubtasksEditor,
    renderTaskDetail: renderTaskDetail
  };
})(window);

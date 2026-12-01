/**
 * TaskFlow Data Store & Simulated REST API Layer
 * Handles persistence in localStorage, seeded demo data, CRUD validation,
 * and strict role-based authorization checks on every mutation.
 */
(function (global) {
  'use strict';

  var STORAGE_KEYS = {
    USERS: 'taskflow_users_v1',
    TASKS: 'taskflow_tasks_v1',
    SESSION: 'taskflow_session_v1',
    ACTIVITIES: 'taskflow_activities_v1',
    THEME: 'taskflow_theme_v1'
  };

  function safeParse(raw, fallback) {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function generateId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function formatOffsetDate(daysFromToday) {
    var d = new Date();
    d.setDate(d.getDate() + daysFromToday);
    var year = d.getFullYear();
    var month = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  // Deterministic fallback hash for environments without crypto.subtle (e.g. file://)
  function fallbackHash(str) {
    var hash = 2166136261;
    for (var i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
    }
    return 'fh_' + (hash >>> 0).toString(16);
  }

  async function hashPassword(password) {
    if (global.crypto && global.crypto.subtle && global.TextEncoder) {
      try {
        var data = new global.TextEncoder().encode('taskflow_salt:' + password);
        var digest = await global.crypto.subtle.digest('SHA-256', data);
        var bytes = Array.from(new Uint8Array(digest));
        return 'sha256_' + bytes.map(function (b) {
          return b.toString(16).padStart(2, '0');
        }).join('');
      } catch (err) {
        return fallbackHash('taskflow_salt:' + password);
      }
    }
    return fallbackHash('taskflow_salt:' + password);
  }

  async function seedIfEmpty() {
    var existingUsers = safeParse(localStorage.getItem(STORAGE_KEYS.USERS), null);
    if (!existingUsers || !existingUsers.length) {
      var demoHash = await hashPassword('Demo@123');
      var seededUsers = [
        {
          id: 'usr_alex',
          name: 'Alex Rivera',
          email: 'alex@taskflow.dev',
          role: 'admin',
          passwordHash: demoHash,
          createdAt: new Date().toISOString()
        },
        {
          id: 'usr_sam',
          name: 'Samira Patel',
          email: 'sam@taskflow.dev',
          role: 'member',
          passwordHash: demoHash,
          createdAt: new Date().toISOString()
        },
        {
          id: 'usr_jordan',
          name: 'Jordan Lee',
          email: 'jordan@taskflow.dev',
          role: 'viewer',
          passwordHash: demoHash,
          createdAt: new Date().toISOString()
        }
      ];
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(seededUsers));
    }

    var existingTasks = safeParse(localStorage.getItem(STORAGE_KEYS.TASKS), null);
    if (!existingTasks) {
      var now = new Date().toISOString();
      var seededTasks = [
        {
          id: 'tsk_101',
          title: 'Design role-based authentication flow',
          description: 'Implement sign-in, registration, session persistence, and Admin/Member/Viewer route & action guards.',
          status: 'done',
          priority: 'high',
          dueDate: formatOffsetDate(-1),
          assigneeId: 'usr_alex',
          createdBy: 'usr_alex',
          tags: ['auth', 'security'],
          subtasks: [
            { id: 'sub_1', title: 'Password hashing utility', done: true },
            { id: 'sub_2', title: 'RBAC permission matrix', done: true }
          ],
          comments: [
            {
              id: 'cmt_1',
              authorId: 'usr_alex',
              authorName: 'Alex Rivera',
              text: 'All role guards are verified on both UI controls and store mutations.',
              createdAt: now
            }
          ],
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'tsk_102',
          title: 'Build responsive Kanban drag-and-drop board',
          description: 'Support smooth HTML5 drag-and-drop across To Do, In Progress, In Review, and Done columns with mobile fallback.',
          status: 'in-progress',
          priority: 'urgent',
          dueDate: formatOffsetDate(1),
          assigneeId: 'usr_sam',
          createdBy: 'usr_alex',
          tags: ['frontend', 'ui'],
          subtasks: [
            { id: 'sub_3', title: 'Desktop 4-column grid', done: true },
            { id: 'sub_4', title: 'Mobile stacked columns', done: true },
            { id: 'sub_5', title: 'Accessible inline status switcher', done: false }
          ],
          comments: [],
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'tsk_103',
          title: 'Add multi-tab real-time BroadcastChannel sync',
          description: 'Broadcast CRUD mutations and comment updates across open browser tabs with a live activity feed.',
          status: 'review',
          priority: 'high',
          dueDate: formatOffsetDate(3),
          assigneeId: 'usr_sam',
          createdBy: 'usr_sam',
          tags: ['realtime', 'sync'],
          subtasks: [
            { id: 'sub_6', title: 'BroadcastChannel publisher & subscriber', done: true },
            { id: 'sub_7', title: 'Storage fallback listener', done: true }
          ],
          comments: [],
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'tsk_104',
          title: 'Audit overdue task highlighting & filters',
          description: 'Ensure overdue tasks are clearly badged and filterable by status, priority, assignee, and search query.',
          status: 'todo',
          priority: 'medium',
          dueDate: formatOffsetDate(-2),
          assigneeId: 'usr_alex',
          createdBy: 'usr_sam',
          tags: ['qa', 'filters'],
          subtasks: [
            { id: 'sub_8', title: 'Verify date comparison in local timezone', done: false }
          ],
          comments: [],
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'tsk_105',
          title: 'Write API structure & user guide documentation',
          description: 'Document local store endpoints, RBAC permissions, and real-time sync behavior for stakeholders.',
          status: 'todo',
          priority: 'low',
          dueDate: formatOffsetDate(6),
          assigneeId: 'usr_jordan',
          createdBy: 'usr_alex',
          tags: ['docs'],
          subtasks: [],
          comments: [],
          createdAt: now,
          updatedAt: now
        }
      ];
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(seededTasks));
    }

    var existingActivities = safeParse(localStorage.getItem(STORAGE_KEYS.ACTIVITIES), null);
    if (!existingActivities) {
      var initialActivities = [
        {
          id: generateId('act'),
          actorName: 'Alex Rivera',
          message: 'initialized the TaskFlow workspace with 5 sample tasks.',
          createdAt: new Date().toISOString()
        }
      ];
      localStorage.setItem(STORAGE_KEYS.ACTIVITIES, JSON.stringify(initialActivities));
    }
  }

  function getUsers() {
    return safeParse(localStorage.getItem(STORAGE_KEYS.USERS), []);
  }

  function saveUsers(users) {
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  }

  function getTasks() {
    return safeParse(localStorage.getItem(STORAGE_KEYS.TASKS), []);
  }

  function saveTasks(tasks) {
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
  }

  function getActivities() {
    return safeParse(localStorage.getItem(STORAGE_KEYS.ACTIVITIES), []);
  }

  function recordActivity(actorName, message) {
    var list = getActivities();
    var entry = {
      id: generateId('act'),
      actorName: actorName,
      message: message,
      createdAt: new Date().toISOString()
    };
    list.unshift(entry);
    if (list.length > 40) {
      list = list.slice(0, 40);
    }
    localStorage.setItem(STORAGE_KEYS.ACTIVITIES, JSON.stringify(list));
    return entry;
  }

  function getUserById(userId) {
    return getUsers().find(function (u) { return u.id === userId; }) || null;
  }

  function getTaskById(taskId) {
    return getTasks().find(function (t) { return t.id === taskId; }) || null;
  }

  function assertAuthorized(allowed, actionLabel) {
    if (!allowed) {
      throw new Error('Unauthorized: Your role does not permit ' + actionLabel + '.');
    }
  }

  function createTask(payload, actor) {
    assertAuthorized(global.TaskAuth.canCreateTask(actor), 'creating tasks');

    var title = (payload.title || '').trim();
    if (!title) {
      throw new Error('Task title is required.');
    }
    if (!payload.dueDate) {
      throw new Error('Due date is required.');
    }

    var now = new Date().toISOString();
    var task = {
      id: generateId('tsk'),
      title: title,
      description: (payload.description || '').trim(),
      status: payload.status || 'todo',
      priority: payload.priority || 'medium',
      dueDate: payload.dueDate,
      assigneeId: payload.assigneeId || actor.id,
      createdBy: actor.id,
      tags: Array.isArray(payload.tags) ? payload.tags.filter(Boolean) : [],
      subtasks: Array.isArray(payload.subtasks) ? payload.subtasks : [],
      comments: [],
      createdAt: now,
      updatedAt: now
    };

    var tasks = getTasks();
    tasks.unshift(task);
    saveTasks(tasks);
    recordActivity(actor.name, 'created task "' + task.title + '"');
    return task;
  }

  function updateTask(taskId, updates, actor) {
    var tasks = getTasks();
    var index = tasks.findIndex(function (t) { return t.id === taskId; });
    if (index === -1) {
      throw new Error('Task not found.');
    }

    var existing = tasks[index];
    assertAuthorized(global.TaskAuth.canEditTask(actor, existing), 'updating this task');

    var nextTitle = updates.title !== undefined ? String(updates.title).trim() : existing.title;
    if (!nextTitle) {
      throw new Error('Task title cannot be empty.');
    }

    var updated = Object.assign({}, existing, updates, {
      title: nextTitle,
      updatedAt: new Date().toISOString()
    });

    tasks[index] = updated;
    saveTasks(tasks);

    if (updates.status && updates.status !== existing.status && Object.keys(updates).length === 1) {
      recordActivity(actor.name, 'moved "' + updated.title + '" to ' + updates.status.replace('-', ' '));
    } else {
      recordActivity(actor.name, 'updated task "' + updated.title + '"');
    }
    return updated;
  }

  function deleteTask(taskId, actor) {
    var tasks = getTasks();
    var existing = tasks.find(function (t) { return t.id === taskId; });
    if (!existing) {
      throw new Error('Task not found.');
    }

    assertAuthorized(global.TaskAuth.canDeleteTask(actor, existing), 'deleting this task');

    var nextTasks = tasks.filter(function (t) { return t.id !== taskId; });
    saveTasks(nextTasks);
    recordActivity(actor.name, 'deleted task "' + existing.title + '"');
    return existing;
  }

  function toggleSubtask(taskId, subtaskId, actor) {
    var task = getTaskById(taskId);
    if (!task) {
      throw new Error('Task not found.');
    }
    assertAuthorized(global.TaskAuth.canEditTask(actor, task), 'updating subtasks');

    var nextSubtasks = (task.subtasks || []).map(function (st) {
      if (st.id === subtaskId) {
        return Object.assign({}, st, { done: !st.done });
      }
      return st;
    });

    return updateTask(taskId, { subtasks: nextSubtasks }, actor);
  }

  function addComment(taskId, text, actor) {
    var clean = (text || '').trim();
    if (!clean) {
      throw new Error('Comment cannot be empty.');
    }
    var task = getTaskById(taskId);
    if (!task) {
      throw new Error('Task not found.');
    }

    var comment = {
      id: generateId('cmt'),
      authorId: actor.id,
      authorName: actor.name,
      text: clean,
      createdAt: new Date().toISOString()
    };

    var tasks = getTasks();
    var index = tasks.findIndex(function (t) { return t.id === taskId; });
    tasks[index] = Object.assign({}, task, {
      comments: (task.comments || []).concat([comment]),
      updatedAt: new Date().toISOString()
    });
    saveTasks(tasks);
    recordActivity(actor.name, 'commented on "' + task.title + '"');
    return tasks[index];
  }

  function updateUserRole(targetUserId, newRole, actor) {
    assertAuthorized(global.TaskAuth.canManageRoles(actor), 'changing user roles');

    var validRoles = ['admin', 'member', 'viewer'];
    if (validRoles.indexOf(newRole) === -1) {
      throw new Error('Invalid role specified.');
    }

    var users = getUsers();
    var index = users.findIndex(function (u) { return u.id === targetUserId; });
    if (index === -1) {
      throw new Error('User not found.');
    }

    users[index] = Object.assign({}, users[index], { role: newRole });
    saveUsers(users);

    // Keep current session aligned if user changed their own role
    var session = safeParse(localStorage.getItem(STORAGE_KEYS.SESSION), null);
    if (session && session.userId === targetUserId) {
      session.role = newRole;
      localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
    }

    recordActivity(actor.name, 'changed ' + users[index].name + '\'s role to ' + newRole.toUpperCase());
    return users[index];
  }

  global.TaskStore = {
    STORAGE_KEYS: STORAGE_KEYS,
    generateId: generateId,
    hashPassword: hashPassword,
    seedIfEmpty: seedIfEmpty,
    getUsers: getUsers,
    saveUsers: saveUsers,
    getUserById: getUserById,
    getTasks: getTasks,
    saveTasks: saveTasks,
    getTaskById: getTaskById,
    getActivities: getActivities,
    recordActivity: recordActivity,
    createTask: createTask,
    updateTask: updateTask,
    deleteTask: deleteTask,
    toggleSubtask: toggleSubtask,
    addComment: addComment,
    updateUserRole: updateUserRole
  };
})(window);

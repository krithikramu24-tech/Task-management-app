/**
 * TaskFlow Real-Time Synchronization Engine
 * Uses BroadcastChannel API + localStorage 'storage' event for true multi-tab
 * live synchronization, plus a single-tab simulated teammate event generator.
 */
(function (global) {
  'use strict';

  var CHANNEL_NAME = 'taskflow_realtime_v1';
  var tabId = 'tab_' + Math.random().toString(36).slice(2, 9);
  var channel = null;
  var listeners = [];

  function init(onRemoteUpdate) {
    if (typeof onRemoteUpdate === 'function') {
      listeners.push(onRemoteUpdate);
    }

    if ('BroadcastChannel' in global) {
      try {
        channel = new global.BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = function (event) {
          var payload = event.data;
          if (!payload || payload.senderTabId === tabId) {
            return;
          }
          notifyListeners(payload);
        };
      } catch (err) {
        channel = null;
      }
    }

    // Fallback & cross-window sync via storage event
    global.addEventListener('storage', function (event) {
      if (
        event.key === global.TaskStore.STORAGE_KEYS.TASKS ||
        event.key === global.TaskStore.STORAGE_KEYS.USERS ||
        event.key === global.TaskStore.STORAGE_KEYS.ACTIVITIES
      ) {
        notifyListeners({
          type: 'storage_sync',
          summary: 'Workspace updated from another tab'
        });
      }
    });
  }

  function notifyListeners(payload) {
    listeners.forEach(function (fn) {
      try {
        fn(payload);
      } catch (err) {
        // Keep other listeners running
      }
    });
  }

  function broadcast(type, summary) {
    var payload = {
      type: type,
      summary: summary || 'Workspace updated',
      senderTabId: tabId,
      timestamp: Date.now()
    };

    if (channel) {
      try {
        channel.postMessage(payload);
      } catch (err) {
        // Ignore channel errors
      }
    }
  }

  /**
   * Simulates a remote team member pushing an update (useful for single-tab demos).
   * Writes directly to the store so the action persists and broadcasts across tabs.
   */
  function simulateIncomingUpdate() {
    var users = global.TaskStore.getUsers();
    var tasks = global.TaskStore.getTasks();
    var actor = users.find(function (u) { return u.role === 'admin'; }) || users[0];

    if (!actor) return null;

    var statusOrder = ['todo', 'in-progress', 'review', 'done'];
    var activeTasks = tasks.filter(function (t) { return t.status !== 'done'; });

    if (activeTasks.length > 0 && Math.random() > 0.35) {
      var target = activeTasks[Math.floor(Math.random() * activeTasks.length)];
      var idx = statusOrder.indexOf(target.status);
      var nextStatus = statusOrder[Math.min(idx + 1, statusOrder.length - 1)];

      var nextTasks = tasks.map(function (t) {
        if (t.id === target.id) {
          return Object.assign({}, t, {
            status: nextStatus,
            updatedAt: new Date().toISOString()
          });
        }
        return t;
      });
      global.TaskStore.saveTasks(nextTasks);

      var summary = actor.name + ' moved "' + target.title + '" to ' + nextStatus.replace('-', ' ');
      global.TaskStore.recordActivity(actor.name, 'moved "' + target.title + '" to ' + nextStatus.replace('-', ' ') + ' (live)');
      broadcast('task_updated', summary);
      return summary;
    }

    var newTask = {
      id: global.TaskStore.generateId('tsk'),
      title: 'Live Sync Check #' + Math.floor(100 + Math.random() * 900),
      description: 'Automatically pushed via real-time simulation stream.',
      status: 'todo',
      priority: 'medium',
      dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
      assigneeId: actor.id,
      createdBy: actor.id,
      tags: ['live', 'sync'],
      subtasks: [],
      comments: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    tasks.unshift(newTask);
    global.TaskStore.saveTasks(tasks);
    var createSummary = actor.name + ' created "' + newTask.title + '"';
    global.TaskStore.recordActivity(actor.name, 'created "' + newTask.title + '" (live)');
    broadcast('task_created', createSummary);
    return createSummary;
  }

  global.TaskRealtime = {
    init: init,
    broadcast: broadcast,
    simulateIncomingUpdate: simulateIncomingUpdate
  };
})(window);

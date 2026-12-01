/**
 * TaskFlow Authentication & Role-Based Authorization (RBAC) Module
 */
(function (global) {
  'use strict';

  function getSession() {
    try {
      var raw = localStorage.getItem(global.TaskStore.STORAGE_KEYS.SESSION);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function setSession(user) {
    var session = {
      userId: user.id,
      email: user.email,
      role: user.role,
      loggedInAt: new Date().toISOString()
    };
    localStorage.setItem(global.TaskStore.STORAGE_KEYS.SESSION, JSON.stringify(session));
    return session;
  }

  function clearSession() {
    localStorage.removeItem(global.TaskStore.STORAGE_KEYS.SESSION);
  }

  function getCurrentUser() {
    var session = getSession();
    if (!session || !session.userId) {
      return null;
    }
    return global.TaskStore.getUserById(session.userId);
  }

  async function login(email, password) {
    var cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('Please enter both your email and password.');
    }

    var users = global.TaskStore.getUsers();
    var user = users.find(function (u) {
      return u.email.toLowerCase() === cleanEmail;
    });

    if (!user) {
      throw new Error('No account found with that email address.');
    }

    var passwordHash = await global.TaskStore.hashPassword(password);
    if (user.passwordHash !== passwordHash) {
      throw new Error('Incorrect password. For demo accounts, use Demo@123.');
    }

    setSession(user);
    global.TaskStore.recordActivity(user.name, 'signed in to the workspace');
    return user;
  }

  function loginDemo(email) {
    var cleanEmail = (email || '').trim().toLowerCase();
    var users = global.TaskStore.getUsers();
    var user = users.find(function (u) {
      return u.email.toLowerCase() === cleanEmail;
    });
    if (!user) {
      throw new Error('Demo account could not be found.');
    }
    setSession(user);
    global.TaskStore.recordActivity(user.name, 'signed in via demo account');
    return user;
  }

  async function register(payload) {
    var name = (payload.name || '').trim();
    var email = (payload.email || '').trim().toLowerCase();
    var password = payload.password || '';
    var role = payload.role || 'member';

    if (name.length < 2) {
      throw new Error('Full name must be at least 2 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Please enter a valid email address.');
    }
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }
    if (['admin', 'member', 'viewer'].indexOf(role) === -1) {
      role = 'member';
    }

    var users = global.TaskStore.getUsers();
    var exists = users.some(function (u) { return u.email.toLowerCase() === email; });
    if (exists) {
      throw new Error('An account with this email already exists.');
    }

    var passwordHash = await global.TaskStore.hashPassword(password);
    var newUser = {
      id: global.TaskStore.generateId('usr'),
      name: name,
      email: email,
      role: role,
      passwordHash: passwordHash,
      createdAt: new Date().toISOString()
    };

    users.push(newUser);
    global.TaskStore.saveUsers(users);
    setSession(newUser);
    global.TaskStore.recordActivity(newUser.name, 'registered as ' + role.toUpperCase());
    return newUser;
  }

  function logout() {
    var user = getCurrentUser();
    if (user) {
      global.TaskStore.recordActivity(user.name, 'signed out');
    }
    clearSession();
  }

  // Authorization Checks (RBAC)
  function canCreateTask(user) {
    return Boolean(user && (user.role === 'admin' || user.role === 'member'));
  }

  function canEditTask(user, task) {
    if (!user || !task) return false;
    if (user.role === 'admin') return true;
    if (user.role === 'member') {
      return task.createdBy === user.id || task.assigneeId === user.id;
    }
    return false;
  }

  function canDeleteTask(user, task) {
    if (!user || !task) return false;
    if (user.role === 'admin') return true;
    if (user.role === 'member') {
      return task.createdBy === user.id;
    }
    return false;
  }

  function canManageRoles(user) {
    return Boolean(user && user.role === 'admin');
  }

  global.TaskAuth = {
    getSession: getSession,
    getCurrentUser: getCurrentUser,
    login: login,
    loginDemo: loginDemo,
    register: register,
    logout: logout,
    canCreateTask: canCreateTask,
    canEditTask: canEditTask,
    canDeleteTask: canDeleteTask,
    canManageRoles: canManageRoles
  };
})(window);

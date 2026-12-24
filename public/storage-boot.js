/* Runs before the module graph. Safari private mode and locked-down WebViews
   can throw SecurityError on localStorage/sessionStorage. Vendor chunks,
   including Supabase, touch storage while they evaluate, which is earlier
   than src/safeLocalStorage.js inside the bundled entry. */
(function installSafeStorage(global) {
  function mockStore() {
    var data = {};
    return {
      getItem: function (key) {
        return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
      },
      setItem: function (key, value) {
        data[key] = String(value);
      },
      removeItem: function (key) {
        delete data[key];
      },
      clear: function () {
        data = {};
      },
      key: function (index) {
        return Object.keys(data)[index] || null;
      },
      get length() {
        return Object.keys(data).length;
      },
    };
  }

  function usable(storage) {
    var probe = '__storage_test__';
    storage.setItem(probe, probe);
    storage.removeItem(probe);
    return true;
  }

  function install(name) {
    try {
      if (usable(global[name])) return;
    } catch (e) {}
    try {
      Object.defineProperty(global, name, {
        configurable: true,
        enumerable: true,
        writable: true,
        value: mockStore(),
      });
    } catch (e2) {}
  }

  install('localStorage');
  install('sessionStorage');
})(typeof window !== 'undefined' ? window : this);

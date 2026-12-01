(function (global) {
  'use strict';
  global.isMonthlyProjectTimelineTask = function (task) {
    return !!task && String(task.frequency || '').trim().toUpperCase() === 'MONTHLY' &&
      /^project[\s_-]+timeline$/i.test(String(task.title || '').trim());
  };
})(window);

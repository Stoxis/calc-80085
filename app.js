(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Calc80085 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ANSWER = '80085';
  const MAX_EXPRESSION_LENGTH = 16;
  const MAX_HISTORY = 40;
  const STORAGE_KEY = 'constant-calc-80085-v1';
  const OPERATORS = new Set(['+', '-', '*', '/']);

  // ---- Pure calculator logic -------------------------------------------------

  function createState(saved) {
    let history = [];
    let nextHistoryId = 1;

    if (saved && Array.isArray(saved.history)) {
      history = saved.history
        .filter((item) => item && typeof item.expression === 'string' && item.result === ANSWER)
        .slice(0, MAX_HISTORY)
        .map((item, index) => ({
          id: Number.isFinite(item.id) ? item.id : index + 1,
          expression: item.expression,
          result: ANSWER
        }));

      const highestId = history.reduce((highest, item) => Math.max(highest, item.id), 0);
      nextHistoryId =
        Number.isFinite(saved.nextHistoryId) && saved.nextHistoryId > highestId
          ? saved.nextHistoryId
          : highestId + 1;
    }

    return { expression: '', showingResult: false, history, nextHistoryId };
  }

  function pretty(expression) {
    return expression
      .replace(/\*/g, ' × ')
      .replace(/\//g, ' ÷ ')
      .replace(/\+/g, ' + ')
      .replace(/-/g, ' − ')
      .trim();
  }

  function trailingNumber(expression) {
    const match = expression.match(/(\d*\.?\d*)$/);
    return match ? match[1] : '';
  }

  function cleanExpression(expression) {
    return expression.replace(/[+\-*/]+$/, '').replace(/\.$/, '');
  }

  function getDisplay(state) {
    if (state.showingResult) return ANSWER;
    return state.expression === '' ? '0' : pretty(state.expression);
  }

  function getExpressionLine(state) {
    if (!state.showingResult || state.expression === '') return '';
    return pretty(state.expression) + ' =';
  }

  function inputDigit(state, digit) {
    if (state.showingResult) {
      return { ...state, expression: digit, showingResult: false };
    }
    if (state.expression.length >= MAX_EXPRESSION_LENGTH) return state;

    const current = trailingNumber(state.expression);
    let expression;

    if (current === '') {
      expression = state.expression + digit;
    } else if (current === '0') {
      expression = state.expression.slice(0, -1) + digit;
    } else {
      expression = state.expression + digit;
    }

    return { ...state, expression, showingResult: false };
  }

  function inputDecimal(state) {
    if (state.showingResult) {
      return { ...state, expression: '0.', showingResult: false };
    }
    if (state.expression.length >= MAX_EXPRESSION_LENGTH) return state;

    const current = trailingNumber(state.expression);
    if (current.includes('.')) return state;

    const expression = current === '' ? state.expression + '0.' : state.expression + '.';
    return { ...state, expression, showingResult: false };
  }

  function inputOperator(state, operator) {
    if (!OPERATORS.has(operator)) return state;

    let expression;

    if (state.showingResult) {
      expression = ANSWER + operator;
    } else if (state.expression === '') {
      expression = '0' + operator;
    } else {
      const last = state.expression.slice(-1);
      if (OPERATORS.has(last) || last === '.') {
        expression = state.expression.slice(0, -1) + operator;
      } else {
        expression = state.expression + operator;
      }
    }

    if (expression.length > MAX_EXPRESSION_LENGTH) return state;
    return { ...state, expression, showingResult: false };
  }

  function equals(state) {
    if (state.showingResult) return state;
    if (state.expression === '') return { ...state, showingResult: true };

    const cleaned = cleanExpression(state.expression);
    if (cleaned === '') {
      return { ...state, expression: '', showingResult: true };
    }

    const entry = {
      id: state.nextHistoryId,
      expression: pretty(cleaned),
      result: ANSWER
    };

    return {
      ...state,
      expression: cleaned,
      showingResult: true,
      history: [entry, ...state.history].slice(0, MAX_HISTORY),
      nextHistoryId: state.nextHistoryId + 1
    };
  }

  function backspace(state) {
    if (state.showingResult) {
      return { ...state, expression: '', showingResult: false };
    }
    return { ...state, expression: state.expression.slice(0, -1), showingResult: false };
  }

  function clear(state) {
    return { ...state, expression: '', showingResult: false };
  }

  function clearHistory(state) {
    if (state.history.length === 0) return state;
    return { ...state, history: [] };
  }

  function reduce(state, action) {
    if (!action || typeof action.type !== 'string') return state;

    switch (action.type) {
      case 'digit':
        return typeof action.digit === 'string' && /^[0-9]$/.test(action.digit)
          ? inputDigit(state, action.digit)
          : state;
      case 'decimal':
        return inputDecimal(state);
      case 'operator':
        return inputOperator(state, action.operator);
      case 'equals':
        return equals(state);
      case 'backspace':
        return backspace(state);
      case 'clear':
        return clear(state);
      case 'clearHistory':
        return clearHistory(state);
      default:
        return state;
    }
  }

  // ---- Browser UI ------------------------------------------------------------

  function setupUI(api) {
    const byId = (id) => document.getElementById(id);
    const resultEl = byId('result');
    const expressionEl = byId('expression');
    const keypad = document.querySelector('.keypad');
    const historyList = byId('history-list');
    const historyEmpty = byId('history-empty');
    const historyCount = byId('history-count');
    const clearHistoryBtn = byId('clear-history');

    function loadSaved() {
      try {
        const raw = window.localStorage.getItem(api.STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (error) {
        return null;
      }
    }

    function save() {
      try {
        window.localStorage.setItem(
          api.STORAGE_KEY,
          JSON.stringify({ history: state.history, nextHistoryId: state.nextHistoryId })
        );
      } catch (error) {
        // Storage can be unavailable (private mode, file restrictions); history still works for this session.
      }
    }

    let state = api.createState(loadSaved());

    function renderHistory() {
      const count = state.history.length;
      historyCount.textContent = String(count);
      historyCount.hidden = count === 0;
      clearHistoryBtn.hidden = count === 0;
      historyEmpty.hidden = count > 0;

      const fragment = document.createDocumentFragment();
      state.history.forEach((item) => {
        const row = document.createElement('li');
        row.className = 'history-item';

        const expression = document.createElement('span');
        expression.className = 'history-expression';
        expression.textContent = item.expression + ' =';

        const answer = document.createElement('span');
        answer.className = 'history-answer';
        answer.textContent = item.result;

        row.append(expression, answer);
        fragment.appendChild(row);
      });

      historyList.replaceChildren(fragment);
    }

    function render(options) {
      const animateAnswer = Boolean(options && options.animateAnswer);
      const display = api.getDisplay(state);

      resultEl.textContent = display;
      resultEl.classList.toggle('is-answer', state.showingResult);
      resultEl.classList.toggle('is-compact', !state.showingResult && display.length >= 8);
      resultEl.classList.toggle('is-tiny', !state.showingResult && display.length >= 12);
      expressionEl.textContent = api.getExpressionLine(state);

      if (animateAnswer) {
        resultEl.classList.remove('pop');
        void resultEl.offsetWidth; // restart the animation
        resultEl.classList.add('pop');
      }

      renderHistory();
    }

    function flash(button) {
      if (!button) return;
      button.classList.add('is-active');
      window.setTimeout(() => button.classList.remove('is-active'), 110);
    }

    function apply(action, button) {
      const next = api.reduce(state, action);
      const changed = next !== state;
      state = next;

      render({ animateAnswer: action.type === 'equals' });
      if (changed) save();
      flash(button);
    }

    function actionFromButton(button) {
      const type = button.dataset.action;
      if (type === 'digit') return { type, digit: button.dataset.digit };
      if (type === 'operator') return { type, operator: button.dataset.operator };
      if (type === 'decimal' || type === 'equals' || type === 'backspace' || type === 'clear') {
        return { type };
      }
      return null;
    }

    keypad.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button || !keypad.contains(button)) return;

      const action = actionFromButton(button);
      if (action) apply(action, button);
    });

    clearHistoryBtn.addEventListener('click', () => {
      const next = api.reduce(state, { type: 'clearHistory' });
      if (next === state) return;
      state = next;
      render();
      save();
    });

    window.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const key = event.key;
      let action = null;
      let selector = null;

      if (/^[0-9]$/.test(key)) {
        action = { type: 'digit', digit: key };
        selector = '[data-action="digit"][data-digit="' + key + '"]';
      } else if (key === '.' || key === ',') {
        action = { type: 'decimal' };
        selector = '[data-action="decimal"]';
      } else if (key === '+' || key === '-' || key === '*' || key === 'x' || key === 'X' || key === '/') {
        const operator = key === 'x' || key === 'X' ? '*' : key;
        action = { type: 'operator', operator };
        selector = '[data-action="operator"][data-operator="' + operator + '"]';
      } else if (key === 'Enter' || key === '=') {
        action = { type: 'equals' };
        selector = '[data-action="equals"]';
      } else if (key === 'Backspace') {
        action = { type: 'backspace' };
        selector = '[data-action="backspace"]';
      } else if (key === 'Escape' || key === 'Delete' || key === 'c' || key === 'C') {
        action = { type: 'clear' };
        selector = '[data-action="clear"]';
      }

      if (!action) return;
      event.preventDefault();

      const button = keypad.querySelector(selector);
      apply(action, button);
    });

    render();
  }

  const api = {
    ANSWER,
    MAX_EXPRESSION_LENGTH,
    MAX_HISTORY,
    STORAGE_KEY,
    createState,
    reduce,
    getDisplay,
    getExpressionLine,
    pretty
  };

  if (typeof document !== 'undefined') {
    setupUI(api);
  }

  return api;
});

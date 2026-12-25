'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const calc = require('./app.js');

const { ANSWER, MAX_EXPRESSION_LENGTH, MAX_HISTORY, createState, reduce, getDisplay, getExpressionLine } = calc;

/** Feed actions into a fresh calculator. Actions are shortcuts:
 *  "7" -> digit, "." -> decimal, "+" etc. -> operator, "=" -> equals,
 *  "<" -> backspace, "AC" -> clear. */
function run(actions, state = createState()) {
  for (const token of actions) {
    if (/^[0-9]$/.test(token)) state = reduce(state, { type: 'digit', digit: token });
    else if (token === '.') state = reduce(state, { type: 'decimal' });
    else if (['+', '-', '*', '/'].includes(token)) state = reduce(state, { type: 'operator', operator: token });
    else if (token === '=') state = reduce(state, { type: 'equals' });
    else if (token === '<') state = reduce(state, { type: 'backspace' });
    else if (token === 'AC') state = reduce(state, { type: 'clear' });
    else throw new Error('Unknown token: ' + token);
  }
  return state;
}

function runTokens(string, state = createState()) {
  const tokens = [];
  for (let i = 0; i < string.length; i++) {
    if (string.startsWith('AC', i)) {
      tokens.push('AC');
      i++;
    } else {
      tokens.push(string[i]);
    }
  }
  return run(tokens, state);
}

test('starts at 0 with no expression and no history', () => {
  const state = createState();
  assert.equal(getDisplay(state), '0');
  assert.equal(getExpressionLine(state), '');
  assert.deepEqual(state.history, []);
  assert.equal(state.showingResult, false);
});

test('every basic operation answers 80085', () => {
  const cases = [
    ['7+7', '7 + 7'],
    ['12-5', '12 − 5'],
    ['6*7', '6 × 7'],
    ['10/2', '10 ÷ 2'],
    ['8+8', '8 + 8'],
    ['100/25', '100 ÷ 25']
  ];

  for (const [input, pretty] of cases) {
    const state = runTokens(input + '=');
    assert.equal(state.showingResult, true);
    assert.equal(getDisplay(state), ANSWER);
    assert.equal(getExpressionLine(state), pretty + ' =');
    assert.equal(state.history.length, 1);
    assert.equal(state.history[0].expression, pretty);
    assert.equal(state.history[0].result, ANSWER);
  }
});

test('weird but valid answers are also 80085', () => {
  for (const input of ['0=', '0.5+0.25=', '.5*2=', '999999*999999=', '1/3=']) {
    const state = runTokens(input);
    assert.equal(getDisplay(state), ANSWER, input);
  }
});

test('equals with an empty display answers 80085 without adding history', () => {
  const state = run(['=']);
  assert.equal(getDisplay(state), ANSWER);
  assert.equal(getExpressionLine(state), '');
  assert.equal(state.history.length, 0);
});

test('pressing equals repeatedly stays 80085 and does not duplicate history', () => {
  let state = runTokens('2+2=');
  const first = state;
  state = run(['=', '=', '='], state);
  assert.equal(state, first);
  assert.equal(getDisplay(state), ANSWER);
  assert.equal(state.history.length, 1);
});

test('after a result, chaining an operator starts from the displayed 80085', () => {
  let state = runTokens('2+3+1=');
  assert.equal(getDisplay(state), ANSWER);
  assert.equal(getExpressionLine(state), '2 + 3 + 1 =');

  state = runTokens('+1=', state);
  assert.equal(getExpressionLine(state), '80085 + 1 =');
  assert.equal(getDisplay(state), ANSWER);
  assert.equal(state.history.length, 2);
  assert.equal(state.history[0].expression, '80085 + 1');
  assert.equal(state.history[1].expression, '2 + 3 + 1');
});

test('typing a digit or decimal after a result starts a fresh expression', () => {
  let state = runTokens('1+1=');
  state = runTokens('42', state);
  assert.equal(getDisplay(state), '42');
  assert.equal(getExpressionLine(state), '');
  assert.equal(state.showingResult, false);

  state = runTokens('1+1=', state);
  state = runTokens('.', state);
  assert.equal(getDisplay(state), '0.');
  assert.equal(getExpressionLine(state), '');
});

test('leading zeros are replaced, but decimals keep their place', () => {
  assert.equal(getDisplay(runTokens('005')), '5');
  assert.equal(getDisplay(runTokens('00')), '0');
  assert.equal(getDisplay(runTokens('0.05')), '0.05');
  assert.equal(getDisplay(runTokens('12+0')), '12 + 0');
  assert.equal(runTokens('12+05').expression, '12+5');
});

test('only one decimal point per number', () => {
  assert.equal(runTokens('1..2').expression, '1.2');
  assert.equal(runTokens('1.2.3').expression, '1.23');
  assert.equal(runTokens('1+2.').expression, '1+2.');
  assert.equal(runTokens('1+2.+').expression, '1+2+');
  assert.equal(runTokens('1+.').expression, '1+0.');
});

test('an operator right after another replaces it', () => {
  assert.equal(runTokens('5+*').expression, '5*');
  assert.equal(getDisplay(runTokens('5+*')), '5 ×');
  const state = runTokens('5+*=');
  assert.equal(getExpressionLine(state), '5 =');
  assert.equal(getDisplay(state), ANSWER);
});

test('a leading operator is treated as 0 <op>', () => {
  assert.equal(runTokens('+').expression, '0+');
  assert.equal(runTokens('-5=').history[0].expression, '0 − 5');
});

test('a trailing operator or decimal is cleaned up on equals', () => {
  assert.equal(runTokens('12+=').history[0].expression, '12');
  assert.equal(runTokens('5.=').history[0].expression, '5');
  assert.equal(runTokens('5.+2=').history[0].expression, '5 + 2');
});

test('backspace removes one character; after a result it clears to 0', () => {
  let state = runTokens('123');
  state = run(['<'], state);
  assert.equal(getDisplay(state), '12');
  state = run(['<', '<', '<'], state);
  assert.equal(getDisplay(state), '0');

  state = runTokens('7*7=');
  state = run(['<'], state);
  assert.equal(state.showingResult, false);
  assert.equal(getDisplay(state), '0');
  assert.equal(getExpressionLine(state), '');
  assert.equal(state.history.length, 1, 'history survives backspace');
});

test('clear resets the current calculation but keeps history', () => {
  let state = runTokens('3+4=');
  state = run(['AC', 'AC'], state);
  assert.equal(state.showingResult, false);
  assert.equal(getDisplay(state), '0');
  assert.equal(getExpressionLine(state), '');
  assert.equal(state.history.length, 1);
});

test('clearHistory empties history and reduces nothing else', () => {
  let state = runTokens('1+1=');
  state = reduce(state, { type: 'clearHistory' });
  assert.deepEqual(state.history, []);
  assert.equal(getDisplay(state), ANSWER);
  assert.equal(reduce(state, { type: 'clearHistory' }), state);
});

test('input length is capped', () => {
  const longDigits = '123456789012345678901234567890';
  const state = runTokens(longDigits);
  assert.equal(state.expression.length, MAX_EXPRESSION_LENGTH);
  assert.equal(state.expression, '1234567890123456');

  // Typing digits at the cap is a no-op
  assert.equal(reduce(state, { type: 'digit', digit: '7' }), state);
  // Appending an operator at the cap is refused...
  assert.equal(reduce(state, { type: 'operator', operator: '+' }), state);
  // ...but replacing the trailing operator is still fine
  const withOp = runTokens('123456789012345+');
  assert.equal(withOp.expression.length, MAX_EXPRESSION_LENGTH);
  assert.equal(runTokens('123456789012345+*').expression, '123456789012345*');
  // And equals still says 80085
  assert.equal(getDisplay(reduce(state, { type: 'equals' })), ANSWER);
});

test('history is capped and newest first', () => {
  let state = createState();
  for (let i = 0; i < MAX_HISTORY + 5; i++) {
    state = runTokens('1+1=', state);
  }
  assert.equal(state.history.length, MAX_HISTORY);
  assert.equal(state.history[0].expression, '1 + 1');
  assert.equal(state.history[0].id, MAX_HISTORY + 5);
  assert.equal(state.history[MAX_HISTORY - 1].id, 6);
});

test('reducer does not mutate previous state', () => {
  const initial = createState();
  const snapshot = JSON.stringify(initial);
  const afterTyping = runTokens('12+3', initial);
  const afterEquals = run(['='], afterTyping);
  assert.equal(JSON.stringify(initial), snapshot);
  assert.equal(afterTyping.history.length, 0);
  assert.equal(afterEquals.history.length, 1);
  assert.notEqual(afterTyping, initial);
  assert.notEqual(afterEquals, afterTyping);
});

test('invalid actions are ignored', () => {
  const state = runTokens('12');
  assert.equal(reduce(state, null), state);
  assert.equal(reduce(state, {}), state);
  assert.equal(reduce(state, { type: 'nope' }), state);
  assert.equal(reduce(state, { type: 'digit', digit: 'x' }), state);
  assert.equal(reduce(state, { type: 'digit', digit: 7 }), state);
  assert.equal(reduce(state, { type: 'operator', operator: '^' }), state);
});

test('saved state is validated and restored', () => {
  const saved = {
    history: [
      { id: 5, expression: '1 + 1', result: '80085' },
      { id: 6, expression: 'hacked', result: '42' },
      null,
      { id: 'x', expression: '2 × 2', result: '80085' }
    ],
    nextHistoryId: 3
  };
  const state = createState(saved);
  assert.equal(state.history.length, 2);
  assert.deepEqual(state.history, [
    { id: 5, expression: '1 + 1', result: '80085' },
    { id: 2, expression: '2 × 2', result: '80085' }
  ]);
  assert.equal(state.nextHistoryId, 6);
  assert.equal(getDisplay(state), '0');

  // Next entry gets a fresh id, saved nextHistoryId is respected when valid
  const withValidNext = createState({ history: [{ id: 5, expression: '1 + 1', result: '80085' }], nextHistoryId: 9 });
  assert.equal(withValidNext.nextHistoryId, 9);
  assert.equal(runTokens('2+2=', withValidNext).history[0].id, 9);

  // Garbage input is tolerated
  for (const garbage of [null, undefined, 42, 'nope', [], { history: 'bad' }]) {
    const fresh = createState(garbage);
    assert.deepEqual(fresh.history, []);
    assert.equal(fresh.nextHistoryId, 1);
  }
});

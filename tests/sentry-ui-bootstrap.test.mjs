import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../services/sentry-init.js', import.meta.url), 'utf8');

function bootstrapWithoutArrayAt() {
  const context = vm.createContext({URL, URLSearchParams});
  vm.runInContext(`
    delete Array.prototype.at;
    globalThis.tracingCalls = 0;
    globalThis.window = {
      location: {href: 'https://example.invalid/'},
      Sentry: {
        browserTracingIntegration() { tracingCalls++; return {name: 'tracing-test-double'}; },
        init(options) { globalThis.options = options; }
      }
    };
  `, context);
  vm.runInContext(source, context);
  return {
    context, options:context.options,
    // Create inputs in the VM realm where Array.prototype.at is absent.
    input:value => vm.runInContext(`(${JSON.stringify(value)})`, context),
  };
}

test('local Sentry bootstrap initializes tracing with Array.at absent', () => {
  const {context, options} = bootstrapWithoutArrayAt();
  assert.equal(vm.runInContext('typeof Array.prototype.at', context), 'undefined');
  assert.equal(context.tracingCalls, 1);
  assert.equal(options.integrations.length, 1);
  assert.equal(options.tracesSampleRate, 0.1);
  assert.equal(options.enabled, undefined);
  assert.equal(options.ignoreErrors, undefined);
});

test('local telemetry sanitization hooks operate with Array.at absent', () => {
  const {options, input} = bootstrapWithoutArrayAt();
  const event = input({
    request:{url:'/stats?token=synthetic&tab=times', query_string:'token=synthetic&tab=times'},
    transaction:'GET /stats?token=synthetic&tab=times',
    breadcrumbs:[{data:{to:'/stats?token=synthetic&tab=times'}}],
  });
  assert.equal(options.beforeSend(event), event);
  assert.equal(event.request.url, '/stats?tab=times');
  assert.equal(event.request.query_string, 'tab=times');
  assert.equal(event.transaction, 'GET /stats?tab=times');
  assert.equal(event.breadcrumbs[0].data.to, '/stats?tab=times');
  const breadcrumb = options.beforeBreadcrumb(input({data:{url:'/stats?token=synthetic&tab=times'}}));
  assert.equal(breadcrumb.data.url, '/stats?tab=times');
  const span = options.beforeSendSpan(input({
    name:'GET /stats?token=synthetic&tab=times',
    attributes:{'url.full':'/stats?token=synthetic&tab=times', 'url.query':'token=synthetic&tab=times'},
  }));
  assert.equal(span.name, 'GET /stats?tab=times');
  assert.equal(span.attributes['url.full'], '/stats?tab=times');
  assert.equal(span.attributes['url.query'], 'tab=times');
});

test('beforeSend preserves synthetic transition abort events without blanket suppression', () => {
  const {options, input} = bootstrapWithoutArrayAt();
  for (const [type, value] of [
    ['AbortError', 'Skipping view transition because skipTransition() was called'],
    ['InvalidStateError', 'Transition was aborted because of invalid state. ViewTransition opt-in disabled.'],
  ]) {
    const event = input({exception:{values:[{type, value}]}});
    assert.equal(options.beforeSend(event), event);
    assert.equal(event.exception.values[0].value, value);
  }
});

test('beforeSend also preserves ordinary errors and the historical Array.at error message', () => {
  const {options, input} = bootstrapWithoutArrayAt();
  for (const value of ['this.o.at is not a function', 'Unrelated application failure']) {
    const event = input({exception:{values:[{type:'TypeError', value}]}});
    assert.equal(options.beforeSend(event), event);
    assert.equal(event.exception.values[0].value, value);
  }
});

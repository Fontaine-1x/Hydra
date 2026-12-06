const Host = (() => {
  const cep = window.__adobe_cep__;
  const scripts = ['core', 'animate', 'transitions', 'keys', 'layout', 'effects', 'text', 'shapes', 'rig'];
  let loading = null;

  const evaluate = (script) => new Promise((resolve) => cep.evalScript(script, resolve));

  function extensionRoot() {
    const path = decodeURI(cep.getSystemPath('extension')).replace(/^file:\/\//, '');
    return path.replace(/^\/([a-zA-Z]:)/, '$1');
  }

  async function load() {
    const root = extensionRoot();
    for (const name of scripts) {
      const file = JSON.stringify(`${root}/host/${name}.jsx`);
      const result = await evaluate(
        `(function () { try { $.evalFile(${file}); return "ok"; } ` +
          `catch (e) { return "${name}.jsx line " + e.line + ": " + e.message; } })()`
      );
      if (result !== 'ok') throw new Error(result);
    }
    const ping = await evaluate('Hydra.ping()');
    return ping.split('|')[1];
  }

  function connect() {
    if (!cep) return Promise.resolve(null);
    if (!loading) loading = load();
    return loading;
  }

  async function run(command, args) {
    if (!cep) return { ok: true, message: `${args.label || command} — preview only` };
    await connect();
    const raw = await evaluate(`Hydra.run(${JSON.stringify(command)}, ${JSON.stringify(JSON.stringify(args))})`);
    const split = raw.indexOf('|');
    if (split < 0) return { ok: false, message: raw || 'After Effects did not respond' };
    return { ok: raw.slice(0, split) === 'ok', message: raw.slice(split + 1) };
  }

  return { live: Boolean(cep), connect, run };
})();

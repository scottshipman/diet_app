module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // Babel always runs top-level `plugins` before any `presets`
      // (including babel-preset-expo below), so our own explicit
      // class-properties/decorators plugins here run before
      // babel-preset-expo's bundled Flow-stripping. React Native's own
      // source uses Flow class-field type annotations with no real
      // initializer (e.g. `static +NONE: 0;` in Event.js — the `+` is
      // Flow's variance sigil, not a value) that must be stripped BEFORE
      // class-properties runs, or class-properties misreads the type
      // annotation as a real assignment, producing a runtime "Cannot
      // assign to read-only property" once that field is genuinely
      // assigned elsewhere. Listed first so it always runs before the
      // class-properties/decorators plugins below, regardless of preset
      // ordering.
      '@babel/plugin-transform-flow-strip-types',
      // WatermelonDB's model decorators (@field, @date, @text, @readonly)
      // use legacy-style decorators, which must be transformed before class
      // properties are. `babel-preset-expo` bundles its own
      // class-properties transform internally, but relying on that
      // implicitly (rather than listing this explicitly, after the
      // decorators plugin) throws "Decorating class property failed" at
      // runtime — only surfaced once a real device/simulator build ran
      // this through Metro, not Jest's separate babel-jest transform.
      ['@babel/plugin-proposal-decorators', { legacy: true }],
      // class-properties, private-methods, and private-property-in-object
      // must all agree on the same `loose` setting when any one of them is
      // listed explicitly (Babel throws if they don't) — adding just
      // class-properties (above) suppressed babel-preset-expo's own
      // internal private-methods handling, breaking unrelated React Native
      // internals that use private class methods (`#foo() {}`).
      ['@babel/plugin-transform-class-properties', { loose: true }],
      ['@babel/plugin-transform-private-methods', { loose: true }],
      ['@babel/plugin-transform-private-property-in-object', { loose: true }],
    ],
  };
};

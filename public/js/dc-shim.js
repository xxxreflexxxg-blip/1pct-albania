/* 1% Albania — runtime i vogël: lidh logjikën e çdo faqeje me petite-vue */
(function () {
  window.DCLogic = class {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(patch) {
      const p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
      Object.assign(this.state, p || {});
      if (this._scope) this._scope.V = this.renderVals();
    }
    forceUpdate() { if (this._scope) this._scope.V = this.renderVals(); }
  };

  window.mountDC = function (Component, defaults) {
    const comp = new Component(Object.assign({}, defaults));
    if (!comp.props) comp.props = Object.assign({}, defaults);
    const scope = PetiteVue.reactive({ V: comp.renderVals() });
    comp._scope = scope;
    PetiteVue.createApp(scope).mount('#app');
    requestAnimationFrame(() => {
      const V = comp.renderVals();
      document.querySelectorAll('[data-dcref]').forEach((el) => {
        const fn = V[el.getAttribute('data-dcref')];
        if (typeof fn === 'function') fn(el);
      });
      if (typeof comp.componentDidMount === 'function') comp.componentDidMount();
    });
    // in-page anchors (#seksioni) and links like index.html#koleksioni scroll smoothly
    document.documentElement.style.scrollBehavior = 'smooth';
  };
})();

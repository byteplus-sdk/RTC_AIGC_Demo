const less = require('less');

module.exports = function compileLess(source) {
  const done = this.async();
  less.render(source, { filename: this.resourcePath }).then(({ css, imports }) => {
    for (const file of imports) this.addDependency(file);
    done(null, css);
  }, done);
};

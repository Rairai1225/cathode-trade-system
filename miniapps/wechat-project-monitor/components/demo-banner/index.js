const { PERSONAL_DEMO_BANNER } = require('../../config/personalDemo');

Component({
  properties: {
    lang: { type: String, value: "zh" },
    compact: {
      type: Boolean,
      value: false
    }
  },
  data: {
    banner: PERSONAL_DEMO_BANNER
  }
});

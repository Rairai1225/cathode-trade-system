Component({
  properties: {
    demoCopy: { type: Boolean, value: false },
    lang: { type: String, value: "zh" },
    todo: {
      type: Object,
      value: {}
    },
    variant: {
      type: String,
      value: 'default'
    }
  }
});

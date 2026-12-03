Component({
  properties: {
    demoCopy: { type: Boolean, value: false },
    lang: { type: String, value: "zh" },
    items: {
      type: Array,
      value: []
    },
    emptyText: {
      type: String,
      value: '暂无需要展示的事项。'
    }
  }
});

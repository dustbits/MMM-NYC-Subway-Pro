/* global Module */

/* MagicMirror²
 * Module: MMM-NYC-Subway-Pro
 *
 * By dustbits
 * MIT Licensed
 */

Module.register("MMM-NYC-Subway-Pro", {
  defaults: {
    updateInterval: 60 * 1000, // refresh every minute
    stops: ["A33N", "A33S"],   // Example: 59th St – Columbus Circle, north/south
    maxEntries: 5
  },

  start: function() {
    this.trains = {};
    this.sendSocketNotification("CONFIG", this.config);
    this.updateDom();
  },

  getStyles: function() {
    return ["MMM-NYC-Subway-Pro.css"];
  },

  socketNotificationReceived: function(notification, payload) {
    if (notification === "TRAINS") {
      this.trains = payload;
      this.updateDom();
    }
  },

  getDom: function() {
    const wrapper = document.createElement("div");
    if (!this.trains || Object.keys(this.trains).length === 0) {
      wrapper.innerHTML = "Loading subway data...";
      return wrapper;
    }

    for (const stop of Object.keys(this.trains)) {
      const stopHeader = document.createElement("h4");
      stopHeader.innerHTML = `Stop ${stop}`;
      wrapper.appendChild(stopHeader);

      const list = document.createElement("ul");
      this.trains[stop].slice(0, this.config.maxEntries).forEach(train => {
        const item = document.createElement("li");
        item.innerHTML = `${train.routeId} → ${train.time}`;
        list.appendChild(item);
      });
      wrapper.appendChild(list);
    }

    return wrapper;
  }
});

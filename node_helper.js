/* eslint-disable */
const NodeHelper = require("node_helper");
const Gtfs = require("gtfs-realtime-bindings");

const ROUTE_TO_FEED = {
  "1":"gtfs","2":"gtfs","3":"gtfs","4":"gtfs","5":"gtfs","6":"gtfs","S":"gtfs",
  "7":"gtfs-7",
  "A":"gtfs-ace","C":"gtfs-ace","E":"gtfs-ace","H":"gtfs-ace","FS":"gtfs-ace",
  "B":"gtfs-bdfm","D":"gtfs-bdfm","F":"gtfs-bdfm","M":"gtfs-bdfm",
  "G":"gtfs-g",
  "J":"gtfs-jz","Z":"gtfs-jz",
  "N":"gtfs-nqrw","Q":"gtfs-nqrw","R":"gtfs-nqrw","W":"gtfs-nqrw",
  "L":"gtfs-l",
  "SI":"gtfs-si"
};

const BASE = "https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/nyct%2F";

module.exports = NodeHelper.create({
  start() { this.started = false; },

  socketNotificationReceived(n, payload) {
    if (n === "CONFIG" && !this.started) {
      this.config = payload || {};
      this.started = true;
      this.schedule();
    }
  },

  schedule() {
    const run = async () => {
      try {
        const arrivals = await this.updateArrivals();
        this.sendSocketNotification("ARRIVALS", { arrivals });
      } catch (e) {
        this.sendSocketNotification("ERROR", { message: e.message || String(e) });
      } finally {
        setTimeout(run, (this.config.refreshSeconds || 30) * 1000);
      }
    };
    run();
  },

  feedsNeeded() {
    const feeds = new Set();
    const wantedRoutes = new Set((this.config.routes || []).map(r => String(r).toUpperCase()));
    // allow stops to carry route hints too (optional)
    for (const s of (this.config.stops || [])) for (const r of (s.routes || [])) wantedRoutes.add(String(r).toUpperCase());

    if (!wantedRoutes.size) {
      ["gtfs","gtfs-7","gtfs-ace","gtfs-bdfm","gtfs-g","gtfs-jz","gtfs-nqrw","gtfs-l","gtfs-si"].forEach(f=>feeds.add(f));
    } else {
      for (const r of wantedRoutes) { const f = ROUTE_TO_FEED[r]; if (f) feeds.add(f); }
    }
    return [...feeds];
  },

  async fetchFeed(feedKey) {
    const res = await fetch(BASE + feedKey); // subway feeds don’t need an API key
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${feedKey}`);
    const buf = Buffer.from(await res.arrayBuffer());
    return Gtfs.transit_realtime.FeedMessage.decode(buf);
  },

  async updateArrivals() {
    const wantedStops = new Set((this.config.stops || []).map(s => s.id));
    const byStop = {};
    const nowSec = Math.floor(Date.now()/1000);

    const messages = await Promise.all(this.feedsNeeded().map(f => this.fetchFeed(f)));
    for (const feed of messages) {
      for (const ent of (feed.entity || [])) {
        const tu = ent.tripUpdate; if (!tu) continue;
        const route = (tu.trip && tu.trip.routeId) ? String(tu.trip.routeId).toUpperCase() : "";
        const headsign = (tu.trip && tu.trip.tripHeadsign) ? tu.trip.tripHeadsign : "";

        for (const stu of (tu.stopTimeUpdate || [])) {
          const stopId = stu.stopId; if (!stopId || !wantedStops.has(stopId)) continue;
          const arr = stu.arrival && stu.arrival.time ? Number(stu.arrival.time) : null;
          const dep = stu.departure && stu.departure.time ? Number(stu.departure.time) : null;
          const t = arr || dep; if (!t || t < nowSec - 15) continue;

          (byStop[stopId] ||= []).push({
            route, headsign, epochSec: t,
            key: `${route}|${stopId}|${t}|${tu.trip && tu.trip.tripId}`
          });
        }
      }
    }

    // dedupe + sort at each stop
    for (const id of Object.keys(byStop)) {
      const uniq = new Map(byStop[id].map(x => [x.key, x]));
      byStop[id] = [...uniq.values()].sort((a,b)=>a.epochSec - b.epochSec);
    }
    return byStop;
  }
});

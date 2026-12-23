# Home Assistant Cards

My personal Lovelace cards for Home Assistant. I built them for my own dashboard, so the labels are German and a few cards expect my sensors. Most of them work in any dashboard, though.

## Installation

In HACS, add `https://github.com/jan-auer/hass-cards` as a custom repository of type **Dashboard**, then download **hass-cards**. It adds the dashboard resource for you.

## Cards

### Weather

Current temperature, humidity and conditions with today's temperature curve in HA's temperature colours.

![Weather card](images/weather-light.png)

```yaml
type: custom:weather-summary-card
temperature: sensor.outdoor_temperature
humidity: sensor.outdoor_humidity
condition: weather.forecast_home
rain_rate: sensor.rain_rate
layout: auto # auto | half | full
```

### Forecast

The coming days on one shared temperature scale.

![Forecast card](images/forecast-days-light.png)

```yaml
type: custom:forecast-days-card
entity: weather.forecast_home
temperature: sensor.outdoor_temperature # optional: today's dot
```

### Rain

Rain today, with any totals you choose beside it and the last 14 days as bars.

![Rain card](images/rain-light.png)

```yaml
type: custom:rain-card
today: sensor.rain_today
rate: sensor.rain_rate
rows:
  - { entity: sensor.rain_event, name: Ereignis }
  - entity: sensor.rain_week
  - entity: sensor.rain_month
```

### Wind

Wind speed, gusts and direction on a compass.

![Wind card](images/wind-light.png)

```yaml
type: custom:wind-card
speed: sensor.wind_speed
gust: sensor.wind_gust
direction: sensor.wind_direction
direction_avg: sensor.wind_direction_10m_avg
max_today: sensor.max_daily_gust
```

### Level

A value on a coloured scale, such as the UV index or air quality.

![Level card](images/level-light.png)

```yaml
type: custom:level-card
entity: sensor.uv_index
max: 11
levels:
  - { from: 0, word: niedrig, color: "#34C759" }
  - { from: 3, word: mäßig, color: "#FFCC00" }
  - { from: 6, word: hoch, color: "#FF9500" }
  - { from: 8, word: sehr hoch, color: "#FF3B30" }
```

### House climate

Per floor, a bar from the coolest to the warmest room in the forecast's colours, with green ticks around the comfort range (20–24 °C), and the average humidity: orange below 30 %, blue above 60 %. Below it, the highest current CO₂ and fine dust in the house, with the last 24 hours as a line against their limits (1000 ppm and 15 μg/m³); a room above the CO₂ limit shows as an orange dot on its floor's bar.

![House climate card](images/house-climate-light.png)

Floors, rooms and sensors come from Home Assistant: each area's floor and its temperature and humidity sensors (area settings), and the CO₂ and PM2.5 sensors in those areas.

```yaml
type: custom:house-climate-card
exclude_areas: [storage] # optional: rooms that don't count, such as unheated ones
tap_action: # optional
  action: navigate
  navigation_path: /lovelace/climate
```

### Waste pickups

The next pickup per bin. It reads a sensor with a `pickups` list (`bin`, `date`) and the `last_dismissed` date; pickups up to it are ticked off.

![Pickups card](images/upcoming-pickups-light.png)

```yaml
type: custom:upcoming-pickups-card
entity: binary_sensor.waste_pickup
bins:
  - { name: Restmüll, icon: mdi:trash-can-outline, color: "#8E8E93" }
  - { name: Altpapier, icon: mdi:newspaper, color: "#FF453A" }
layout: stacked # stacked | side-by-side (for a full-width card)
```

![Pickups card, side by side](images/upcoming-pickups-side-by-side-light.png)

### Tab bar

A floating tab bar for a view's footer.

![Tab bar](images/tab-bar-light.png)

```yaml
footer:
  card:
    type: custom:floating-tab-bar
    tabs:
      - { path: home, icon: mdi:home-outline, label: Home }
      - { path: weather, icon: mdi:weather-partly-cloudy, label: Wetter }
    parent_tab: home # on subpages: the tab to highlight
    position: bottom # bottom | top-right (reserves no space)
```

With `position: top-right` in kiosk mode, Home Assistant's top bar makes room for the tab bar: subviews keep the back
arrow with a larger title beside it, and the top bar's background only shows once the page is scrolled. Other views hide
the top bar. Outside kiosk mode it stays as it is, and the tab bar sits below it.

### Filter

Pills that show or hide whole sections of a view.

![Filter bar](images/filter-light.png)

```yaml
header:
  card:
    type: custom:filter-bar
    group: rooms
    default: all
    items:
      - { name: EG, value: eg }
      - { name: OG, value: og }
sections:
  - type: grid
    cards:
      - type: custom:filter-section
        group: rooms
        show_for: [all, eg]
        cards: [...]
```

### Room tile

HA's area card with a photo or colour strip, highlighted while the room is in use. Add [room controls](#room-controls-card-feature) as its buttons, below the name or beside it.

![Room tile with the buttons below](images/room-tile-light.png)

![Room tile with the buttons inline](images/room-tile-inline-light.png)

```yaml
type: custom:room-tile-card
area: living_room
identity: photo # photo | photo-large | strip
highlight: room # room | warm | neutral
highlight_entities: [light.living_room]
features_position: bottom # bottom | inline
features:
  - type: custom:room-controls
    controls:
      - entity: light.living_room
      - entity: cover.living_room
      - entity: media_player.living_room
```

### Vacuum

A robot vacuum as a tile, with buttons while it's cleaning.

![Vacuum tile card](images/vacuum-tile-light.png)

```yaml
type: custom:vacuum-tile-card
entity: vacuum.robot
battery_entity: sensor.robot_battery
features:
  - type: vacuum-commands
    commands: [start_pause, return_home]
```

### Message

A text field with a send button that hands the text straight to a script, for example a spoken announcement. Tap the button or the keyboard's send key.

```yaml
type: custom:message-card
script: script.announce
label: Nachricht
icon: mdi:message-text-outline # optional
button: Senden
button_icon: mdi:send # optional
field: message # the script variable that gets the text
enabled: "{{ is_state('input_boolean.announce', 'on') }}" # optional: sending only works while this is true
```

### Room controls (card feature)

A room's row of buttons, up to four slots, on cards about an area: the room tile and HA's area card.

```yaml
features:
  - type: custom:room-controls
    controls:
      - entity: light.kitchen
      - entity: switch.coffee_machine
```

### Group volume (card feature)

A speaker's volume, on cards about a media player. Playing alone it's HA's own volume slider. In a group it's one slider for the whole group that keeps the balance between rooms, like the Sonos app, plus a slider per room: behind a fold-out button, or always shown.

```yaml
features:
  - type: custom:group-volume
    rooms: folded # or open
```

## Select on focus

Set `--select-on-focus: 1` on a text field's host, and tapping the field selects its whole value. I use it on a number field from custom-card-features:

```yaml
styles: |
  :host { --select-on-focus: 1; }
```

## License

MIT. To work on the cards, see [DEVELOPMENT.md](DEVELOPMENT.md).

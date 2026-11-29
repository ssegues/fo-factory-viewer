# Changelog

Versions follow `MAJOR.MINOR.PATCH`. A MINOR step adds a capability and a PATCH step fixes or polishes one; 1.0 is the first version anyone can use on their own D365 data without installing anything. The version lives in `package.json` and is shown in the viewer header.

## 1.0.1 — 2026-11-29

- **Privacy, enforced by the browser.** The viewer, warehouse and open pages carry a content security policy: they may contact only their own site, plus the pinned three.js on jsDelivr for the 3D pages. A request to any other site, whether a fetch, a beacon, an image or a socket, is refused by the browser itself. Pages send no referrer to other sites.
- **Warehouse choice kept out of the address.** For an opened package, the chosen warehouse and flow are kept after `#` in the address, which the browser never sends to the site, instead of in the query string, where the warehouse ID went to the web server with every page load.
- **Safer package reading.** Each ZIP entry is inflated only up to the size the package states, and 200 MB of XML in total, so a damaged or crafted package cannot exhaust the browser's memory. Files in other languages are identified from their first 8 KB instead of being read in full. XML character references are decoded in one pass (`&amp;#65;` stays `&#65;`), and an invalid one no longer stops the reading.
- **Large packages.** Route operations, their properties and requirements, and BOM lines are indexed by route and operation instead of being scanned once per operation: a package with 40,000 route operations builds in under 2 seconds instead of about 25. The result is unchanged.

## 1.0.0 — 2026-11-28

The first general release: anyone can now open their own D365 F&O factory in 3D from the online demo, with nothing uploaded.


- **See your own factory.** A new page, *Open your own factory*, reads a Data management package (XML) exported from Dynamics 365 F&O directly in the browser and opens it as a factory floor: production units, resource groups, resources, routes and BOMs, for the site you choose and an effective date. Nothing is uploaded; the package is kept in the browser's storage on that device until it is forgotten, with the model choices and layout moves made on it. The page lists the entities to export and ticks the ones it finds, recognising files by name or, in packages exported in another language, by their XML element. Warehouse entities in the same package open the warehouse page; released products add item names for the crate icons. 3D models are chosen from resource, group and capability names as a starting point. Works on the online demo, linked from the data label of the viewer.
- **One package reader.** `tools/import-dmf.mjs` and `tools/import-warehouse.mjs` now use the same code as the browser (`viewer/dmf/`); their output for USMF site 1 is unchanged. Entity files written in UTF-16 are read too.
- **Narrow screens.** Below 1600 px the top bar wraps beside the details panel instead of running off the screen, the hint and panels move below it, and the data label moves above the timeline.

## 0.10.0 — 2026-11-27

- **Click an operation.** In Route mode the operation tags (OP 10, OP 20…) can be clicked. The details panel shows the operation's setup time, run time per unit, resource quantity, required capabilities with their minimum level, eligible resources, secondary operations with their own requirement and resources, the next operation and the costing resource. Eligible resources are marked on the floor in teal and secondary resources in orange; a resource that can run several operations of the route lists them all, and each click shows the next one. Clicking the floor clears the marks. Everything comes from the route data already extracted.
- **Operations of an order.** In Orders mode the operation tags of the selected order can be clicked too, and resources that only assist (secondary jobs) get an orange tag. The panel shows the operation's status (started, completed), scheduled start and end, the scheduled span against the job hours in the ERP, the order quantity, setup and run time, the resource efficiency and a planned duration marked *derived* (setup + run × quantity ÷ efficiency), which is not an ERP value. Below, a small timeline draws each job of the operation, primary in teal and secondary in orange, and says so when the ERP jobs carry no duration. The resources of those jobs are marked on the floor.
- **Load on the floor.** In Orders mode a *Load* button colours each resource by its planned hours inside the timeline window: all orders when none is selected, or the window of the selected order. The hours are the ERP job hours (or the scheduled span when jobs carry none), shared out by how much of each job falls in the window; a ring from blue to red and a label with the hours mark each loaded resource, with a key in the corner. Clicking a resource adds its planned load, jobs and orders in the window, its share of the window (no calendar applied) and whether the ERP flags it as a bottleneck. Resources flagged as bottlenecks get a red tag; USMF site 1 has none, and the hint says so. It is called *planned load*, never OEE.

## 0.9.0 — 2026-11-20

- **Product icons.** Material crates on the factory floor carry a label with an icon for what they hold: speaker, cable, electronics, magnet, coil, laser and optics, screen, foam and rubber, casing, metal part, packaging, liquid or kit. The icon is chosen from the item name (for example *WiringHarness* is a cable, *SpeakerDampingFoam* foam); an item with no matching word stays a plain crate. Order output crates show the product, and route crates take turns with the items of their leg.
- On the warehouse page, the box in a location with a fixed item carries that item's icon, and the forklift's load shows the item of the line it is replaying. Other boxes stay plain: they are still decorative.
- A **Materials** tab in the Models panel lists the items with the icon each one gets and why, and sets an icon per item or per product group. Most specific rule wins: item › product group › name › plain box. Saved in `visuals.json` with the resource models; both pages use it.
- Item names and product groups come from released products (`ReleasedProductsV2`, GET only) into `data/<set>/items.json`, read by `tools/extract-items.mjs` and by every **Refresh orders** and **Refresh work**. Details panels show item names next to item numbers.
- The pictograms are drawn on a canvas at run time (`viewer/icons.js`): no image files.

- **Online demo** on GitHub Pages (https://ssegues.github.io/fo-factory-viewer/) with the sample data. A root `index.html` opens the viewer; `.nojekyll` makes GitHub serve the files as they are.

- Routes and production order paths now start on the resource of the first operation instead of the raw material area. The violet material flow already shows where the components come from. Carts start in the first operation, and an order marker appears on its first resource once its material has arrived.
- The output of the last operation is no longer an operation leg: it leaves as a violet warehouse flow, through the group's output bay, to the output location or finished goods, labelled **OUTPUT**. Route carts end at the last operation. In the Orders mode, a violet crate carries the order's output to finished goods after its last job; on a selected order's path the violet output leg appears only once the last operation has ended.
- Fix: the selected order's path took a cyan tint from its chevron texture; it now shows the order's own colour.
- **Playback speed** on the orders timeline (0.1× to 4×), remembered on this device.
- A selected order's replay is scaled to its own jobs: travel takes a quarter of the order's duration (at most the usual travel) and the minimum busy time is dropped, so a 30-minute order fills the loop instead of hours of travel. With all orders shown, nothing changes.
- **ERP connection panel** on the factory page: where the connection points (environment, URL, shortened tenant and client IDs), whether the encrypted secret is stored, and a **Test connection** button that makes one GET. The secret never reaches the page.
- **Production order selector** in the Orders mode, grouped by status (Started, Released, Scheduled, …). Selecting an order shows only that order, loops the timeline over its jobs, brings its resources into view and fills the detail panel with quantities, route, jobs and parent order. Links can open an order directly with `?order=P000192`.
- The selected order's path is drawn in its colour, from raw material through each resource to finished goods. The part still ahead is faint, the part already travelled is brighter, and each stop is tagged with its operation numbers.
- An order without route operations or scheduled jobs (for example a started order whose jobs were never generated) is now explained instead of being invisible: it is shown at the warehouse its BOM lines consume from.

## 0.8.4 — 2026-11-16

- Fix: the **Floor** level of the factory layout editor was cut off once **Areas** was added; the level buttons now wrap onto a second line.

## 0.8.3 — 2026-11-16

- **Movable logistics areas** on the factory floor. A new **Areas** level in the layout editor moves the raw material area, the finished goods area and each production warehouse of the strip at the back, with their pallets and painted locations.
- Routes, material lanes and production order paths start and end at the new positions. Saved in `layout.json` with the rest of the layout.

## 0.8.2 — 2026-11-16

- **Floor size and shape**, on both pages. In the layout editor, the new **Floor** level draws the floor as sections: drag a section to move it, drag its corner or edge handles to resize it, add sections for an L, T or U shaped hall or an annex, or go back to the automatic rectangle. **Apply floor** saves the shape and rebuilds the hall around it: walls on the back- and left-facing edges, edge markings, lamps, the logistics lane and the camera framing.
- The editor reports machines, groups or warehouse locations left outside the new floor before applying.
- Shapes are saved with the layout (`layout.json`, and per warehouse in `warehouse-layout.json`); the local server validates them. With the sample data set they last for the browser session.
- `viewer/floor.js` is the first module shared by both pages.

## 0.8.1 — 2026-11-16

- **Manual warehouse layout.** A **Layout** button on the warehouse page moves whole rack aisles and floor areas, with all their locations. Dock locations stay along the dock wall. Undo, reset of the selected block or of the whole warehouse, and an overlap warning, as on the factory page.
- Forklift trips and the replay of warehouse work follow the moved locations.
- Saved per data set in `data/<set>/warehouse-layout.json`, per warehouse, as offsets from the automatic layout. The sample data set is never written.

## 0.8.0 — 2026-11-16

- **Manual layout.** A **Layout** button on the factory page opens an editor: drag resources, resource groups or whole production units across the floor. Groups move with their resources and units with their groups. Moves snap to half a metre, stay on the site floor, and can be undone or reset.
- Routes, material lanes and production order paths follow the new positions at once.
- Positions are saved per data set in `data/<set>/layout.json` as offsets from the automatic layout, so anything not moved, including resources that appear in a later extract, keeps its automatic place. The local server validates the file; the sample data set is never written.
- Overlapping units, groups or resources are reported in the editor, not blocked.

## 0.7.1 — 2026-11-15

- The project is renamed **FO Factory Viewer** (previously FactoryOps Lab), to avoid confusion with an existing commercial product.
- Licensed under the **GNU AGPL v3.0**, with a separate commercial licence available from the author. The README explains both and how contributions are accepted.
- The README, licence, example connection file and screenshots are ready for publication.

## 0.7.0 — 2026-11-14

- **Real warehouse work** on the warehouse page. A Warehouse work view lists the work orders of the selected warehouse (type, status, source order, lines) and a forklift replays each one, picking and putting at its real locations in line order. Click a work order to replay it; its lines show in the details panel. Speed and timing are illustrative.
- `tools/import-warehouse-work.mjs` merges warehouse work headers and lines from a Data management package into `warehouses.json`. Lines without a known location are kept and flagged.
- **Refresh work** button on the warehouse page: the local server re-reads warehouse work headers and lines from the ERP (GET only, `tools/extract-warehouse-work.mjs`) and reloads the work view. OData and Data management give the same result; both share one mapping.
- The OData client keeps the server's error message and supports single-company and `$top` reads, for diagnosing access errors.
- The illustrative flows are now labelled as such, and the warehouse selector shows how many work orders each warehouse has.

## 0.6.0 — 2026-11-14

- **Warehouse page (proof of concept)**, reached from a Factory / Warehouse switch in the header. Pick a warehouse and see it laid out from its ERP structure: rack rows by aisle, rack, shelf and bin, floor areas, and dock-side locations, coloured by zone. Locations are clickable.
- Forklifts show put-away, replenishment, picking and production supply between real locations of the right type. These trips are illustrative, not real warehouse work, and the box fill is decorative.
- `tools/import-warehouse.mjs` converts a warehouse Data management package into `warehouses.json`.
- Factory floor: the warehouses that production works with are drawn as a strip of painted locations at the back of the hall, and routes start and end at the input and output locations the ERP names.
- **Material flow** on the factory floor, in violet. Route view: components travel from the location the BOM line consumes from to the group's input bay and on to the resource. Orders view: a crate reaches each resource as its job starts, using the order's own BOM lines (warehouse, location, operation). A **Material** button hides or shows it.
- The order read now includes production order BOM lines; the structure import includes each BOM line's consumption warehouse and resource-consumption flag.

## 0.5.0 — 2026-11-14

- Three new models for the mapping panel: **3D printer**, **paint booth** and **floor location** (a marked bay on the floor, for a resource that is only a place).
- Input and output locations of each resource group are imported from the Data management package and painted on the floor as IN and OUT bays showing warehouse and location. They are clickable and listed in the resource details.
- Re-importing the structure keeps the production orders already merged into the snapshot.

## 0.4.0 — 2026-11-14

- **Models** panel in the viewer: map ERP resources to the model shown for them, with rules by resource, resource group, resource type and capability, and a default. The most specific rule wins and each resource shows which rule decided.
- Changes apply to the scene at once and are saved to the snapshot's `visuals.json` through the local server. Nothing is written to the ERP.
- Suggestions from the resource name are offered for machines, never applied automatically.

## 0.3.0 — 2026-11-14

- **Refresh orders** button: the local server re-reads production orders, route operations and scheduled jobs (GET only) and reloads the Orders view.
- The server no longer serves `*.local.json` files.
- New press and inspection cells, a jointed robot arm, jointed workers.
- Ambient decoration: pendant lamps, dust, a logistics lane with tugger trains and pedestrians.
- Running machines light a frame on the floor.
- The version is shown in the viewer header.

## 0.2.0 — 2026-11-13

- Import of a Data management package (template "410 - Production control") into a snapshot: production units, resource groups, resources, capabilities, routes and BOMs.
- Read-only OData extraction of production orders, route operations and scheduled jobs.
- Operation eligibility resolved from resource requirements (resource, group, type, capability).
- Manual workstations for personnel who are primary on an operation; subcontractor and coating-tank models.
- Orders view replays real scheduled dates on a timeline.
- Route lanes light only while a cart uses them; toggle for empty resource groups.

## 0.1.0 — 2026-11-13

- First viewer: a 3D shop floor generated from the hierarchy site → production unit → resource group → resource.
- Floor, Route and Orders views on invented sample data.
- CNC, robot and packaging models exported from Blender.

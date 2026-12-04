/**
 * GTA VI Crew Map, Social Graph, Campaign Tavern, and Dot-Grid fixtures.
 *
 * Restores the exact four pinned GTADB landmark records (L1, L2, L15, L52) from
 * commit `c47b7afd83b5578cfd4a8ecda4cb38684eeab658` (`map/data/6/landmarks.json`,
 * blob `595cfcdf88f12c260b6359ab7421dafd9b6dd3ad`) with full-precision game
 * coordinates, raw arrays, tags, and uncertainty preserved.
 *
 * Synthetic crew posts, objectives, drawings, and local media fixtures remain
 * explicitly tagged `origin: 'fixture'` and never overwrite source geography.
 */
import type {
  AttachmentSummary,
  EntityDetail,
  LayoutPlacement,
  MapSource,
  ObjectiveProgress,
  RelationSummary,
  SpatialFrame,
  SpatialRef,
  ViewSpec,
} from './contracts'

export const GTADB_COMMIT = 'c47b7afd83b5578cfd4a8ecda4cb38684eeab658'
export const GTADB_ATTRIBUTION = 'GTADB day reference map (CC BY 4.0 — GTADB and contributors)'
export const GTADB_ATTRIBUTION_URL = 'https://map.gtadb.org'

export const FRAMES: readonly SpatialFrame[] = [
  {
    id: 'frame.gta6.gtadb',
    revision: '1',
    kind: 'cartesian-2d',
    dimension: 2,
    axes: [
      { name: 'x', direction: 'right', units: 'gtadb_unit' },
      { name: 'y', direction: 'up', units: 'gtadb_unit' },
    ],
    bounds: { min: [-16384, -16384], max: [16384, 16384] },
  },
  {
    id: 'frame.gta6.graph',
    revision: '1',
    kind: 'cartesian-2d',
    dimension: 2,
    axes: [
      { name: 'x', direction: 'right', units: 'layout_px' },
      { name: 'y', direction: 'down', units: 'layout_px' },
    ],
  },
  {
    id: 'frame.dotgrid.canvas',
    revision: '1',
    kind: 'cartesian-2d',
    dimension: 2,
    axes: [
      { name: 'x', direction: 'right', units: 'layout_unit' },
      { name: 'y', direction: 'down', units: 'layout_unit' },
    ],
    bounds: { min: [0, 0], max: [1600, 1000] },
    grid: { shape: 'dot', spacing: 40, unitLabel: 'units' },
  },
  {
    id: 'frame.campaign.tavern.upper',
    revision: '1',
    kind: 'cartesian-2d',
    dimension: 2,
    axes: [
      { name: 'x', direction: 'right', units: 'feet' },
      { name: 'y', direction: 'down', units: 'feet' },
    ],
    bounds: { min: [0, 0], max: [120, 80] },
    grid: { shape: 'square', spacing: 5, unitLabel: '5 ft' },
  },
]

export const VIEWS: readonly ViewSpec[] = [
  {
    id: 'gta6.map',
    revision: '1',
    kind: 'map',
    title: 'GTA VI — Crew Map',
    subtitle: 'GTADB day reference tiles with shared crew posts, objectives, routes & pinned landmarks',
    worldId: 'world.gta6.leonida',
    contextId: 'context.crew.alpha',
    partitionId: 'overworld',
    frameRef: { id: 'frame.gta6.gtadb', revision: '1' },
  },
  {
    id: 'gta6.graph',
    revision: '1',
    kind: 'graph',
    title: 'GTA VI — Social & Knowledge Graph',
    subtitle: 'Same canonical Places, Posts, Objectives & Sources with independent layout placements',
    worldId: 'world.gta6.leonida',
    contextId: 'context.crew.alpha',
    partitionId: 'graph',
    frameRef: { id: 'frame.gta6.graph', revision: '1' },
  },
  {
    id: 'dotgrid.canvas',
    revision: '1',
    kind: 'canvas',
    title: 'Freeform Dot-Grid Canvas',
    subtitle: 'Reusable blank/dot-grid template sharing the exact same Canvas host and drawing commands',
    worldId: 'world.canvas.scratch',
    contextId: 'context.crew.alpha',
    partitionId: 'board',
    frameRef: { id: 'frame.dotgrid.canvas', revision: '1' },
  },
  {
    id: 'campaign.tavern.upper',
    revision: '1',
    kind: 'map',
    title: 'Campaign — Tavern Upper Floor',
    subtitle: 'Square-grid interior scene demonstrating GM-only secret filtering vs. player view',
    worldId: 'world.campaign.oakhaven',
    contextId: 'context.campaign.party1',
    partitionId: 'tavern-upper',
    frameRef: { id: 'frame.campaign.tavern.upper', revision: '1' },
  },
]

export const MAP_SOURCES: Readonly<Record<string, readonly MapSource[]>> = {
  'gta6.map': [
    {
      id: 'source.gta6.gtadb.day-demo',
      kind: 'tile-pyramid',
      label: 'GTADB day reference map',
      frameRef: { id: 'frame.gta6.gtadb', revision: '1' },
      status: 'ready',
      manifestUrl: 'gta6-reference/reference-map.json',
      sourceRevision: GTADB_COMMIT,
      attribution: GTADB_ATTRIBUTION,
      attributionUrl: GTADB_ATTRIBUTION_URL,
      initialBounds: { min: [-1500, -500], max: [4000, 4500] },
      coverageBounds: { min: [-12288, -10240], max: [6144, 12288] },
      detailViewBounds: { min: [500, 0], max: [2500, 3300] },
      tileConfig: {
        tileSizePx: 256,
        logicalZ0SizePx: 1024,
        logicalZ0TilesPerSide: 4,
        minZoom: 2,
        maxZoom: 4,
        filenameTemplate: '{z}/{z},{y},{x}.jpg',
      },
    },
  ],
  'gta6.graph': [],
  'dotgrid.canvas': [
    {
      id: 'source.dotgrid.default',
      kind: 'dot-grid',
      label: 'Dot grid (40 unit spacing)',
      frameRef: { id: 'frame.dotgrid.canvas', revision: '1' },
      status: 'ready',
      grid: { shape: 'dot', spacing: 40, unitLabel: 'units' },
    },
  ],
  'campaign.tavern.upper': [
    {
      id: 'source.tavern.upper.grid',
      kind: 'square-grid',
      label: 'Tavern Upper Floor (5 ft tactical grid)',
      frameRef: { id: 'frame.campaign.tavern.upper', revision: '1' },
      status: 'ready',
      grid: { shape: 'square', spacing: 5, unitLabel: '5 ft' },
    },
  ],
}

export const DEMO_ATTACHMENTS: Readonly<Record<string, AttachmentSummary>> = {
  'asset.demo.clip': {
    id: 'asset.demo.clip',
    kind: 'video',
    title: 'Landing mishap clip (local fixture)',
    url: '/videos/big-buck-bunny.mp4',
    posterUrl: '/images/gallery-2.svg',
    status: 'ready',
    attribution: 'Local Tint docs fixture (Big Buck Bunny clip)',
    isFixture: true,
  },
  'asset.demo.screenshot': {
    id: 'asset.demo.screenshot',
    kind: 'image',
    title: 'Vice Beach sunset screenshot (fixture)',
    url: '/images/gallery-1.svg',
    status: 'ready',
    attribution: 'Local Tint docs fixture artwork',
    isFixture: true,
  },
}

export type SeedEntityRecord = {
  detail: EntityDetail
  worldId: string
  contextId?: string
  gmOnly?: boolean
}

export type SeedSpatialRecord = {
  id: string
  viewId: string
  entityId: string
  layerId: string
  symbol: 'place' | 'post' | 'objective' | 'drawing' | 'occurrence' | 'secret'
  label: string
  shortLabel?: string
  recordId?: string
  badge?: string
  movable?: boolean
  contextId?: string
  gmOnly?: boolean
  spatialRef: SpatialRef
}

export type SeedLayoutRecord = {
  id: string
  viewId: string
  entityId: string
  layerId: string
  unlocated?: boolean
  gmOnly?: boolean
  placement: LayoutPlacement
}

/** Exact pinned GTADB raw arrays from commit c47b7afd83b5578cfd4a8ecda4cb38684eeab658. */
const RAW_GTADB_RECORDS = {
  L1: [
    'Vice Regal Hotel, Washington Beach, Vice Beach',
    [1409.40126306379, 2803.2135475894142],
    [1142, 720],
    'The Ritz-Carlton Bal Harbour, 10295 Collins Ave, Bal Harbour, FL 33154, USA',
    [25.898996, -80.1232991],
    [676, 560],
    ['hotel'],
    '166624',
    [1796255729, 1794896207, 1754050530],
  ],
  L2: [
    'Aichi, Washington Beach, Vice Beach',
    [1491.644642010651, 2633.3023385608108],
    [322, 301],
    'Akoya Condominium, 6365 Collins Ave, Miami Beach, FL 33141, USA',
    [25.8460686, -80.11969669999999],
    [994, 667],
    ['residential'],
    'b54738',
    [1795910414, 1764232837, 1753986829],
  ],
  L15: [
    '?, Washington Beach, Vice Beach',
    [1973.4422339268026, 1715.5651119095949],
    [1698, 1228],
    'Faena House, 3315 Collins Ave, Miami Beach, FL 33140, USA',
    [25.8078284, -80.1233677],
    [1764, 1982],
    ['construction'],
    '2cba2b',
    [1796269780, 1792074952, 1758652354],
  ],
  L52: [
    'Diamond Sands Hotel, Shore Dr, Ocean Beach, Vice Beach',
    [1896.4217545099118, 277.93680572404116],
    [],
    'Beach Park Hotel, 600 Ocean Dr, Miami Beach, FL 33139, USA',
    [25.775693, -80.131826],
    [1188, 734],
    ['hotel', 'unconfirmed'],
    '6286ac',
    [1795907544, 0, 1754035930],
  ],
} as const

export function createSeedData(): {
  entities: SeedEntityRecord[]
  spatial: SeedSpatialRecord[]
  layouts: SeedLayoutRecord[]
  relations: RelationSummary[]
  progress: ObjectiveProgress[]
} {
  const gtadbFrame = { id: 'frame.gta6.gtadb', revision: '1' }
  const dotFrame = { id: 'frame.dotgrid.canvas', revision: '1' }
  const tavernFrame = { id: 'frame.campaign.tavern.upper', revision: '1' }

  const entities: SeedEntityRecord[] = [
    // --- 4 Pinned GTADB Landmark Records (L1, L2, L15, L52) ---
    {
      worldId: 'world.gta6.leonida',
      detail: {
        id: 'place.gtadb.L1',
        kind: 'place',
        title: 'Vice Regal Hotel, Washington Beach, Vice Beach',
        subtitle: 'GTADB L1 · source-reported place',
        revision: '1',
        status: 'source_reported',
        tags: ['hotel'],
        sourceRecordId: 'L1',
        gamePosition: [1409.40126306379, 2803.2135475894142],
        provenance: {
          origin: 'imported',
          sourceId: 'gtadb',
          sourceRevision: GTADB_COMMIT,
          upstreamId: 'L1',
          attribution: GTADB_ATTRIBUTION,
          independentlyVerified: false,
          status: 'confirmed',
          nameStatus: 'source_reported',
          verification: 'source_reported',
        },
        body: 'Pinned GTADB reference place L1 in Washington Beach, Vice Beach. Read-only imported geography; independent in-game validation is false.',
        realWorldCounterpart: {
          name: 'The Ritz-Carlton Bal Harbour, 10295 Collins Ave, Bal Harbour, FL 33154, USA',
          latitude: 25.898996,
          longitude: -80.1232991,
        },
        rawSource: RAW_GTADB_RECORDS.L1,
      },
    },
    {
      worldId: 'world.gta6.leonida',
      detail: {
        id: 'place.gtadb.L2',
        kind: 'place',
        title: 'Aichi, Washington Beach, Vice Beach',
        subtitle: 'GTADB L2 · source-reported place',
        revision: '1',
        status: 'source_reported',
        tags: ['residential'],
        sourceRecordId: 'L2',
        gamePosition: [1491.644642010651, 2633.3023385608108],
        provenance: {
          origin: 'imported',
          sourceId: 'gtadb',
          sourceRevision: GTADB_COMMIT,
          upstreamId: 'L2',
          attribution: GTADB_ATTRIBUTION,
          independentlyVerified: false,
          status: 'confirmed',
          nameStatus: 'source_reported',
          verification: 'source_reported',
        },
        body: 'Pinned GTADB reference place L2 in Washington Beach, Vice Beach. Read-only imported geography; independent in-game validation is false.',
        realWorldCounterpart: {
          name: 'Akoya Condominium, 6365 Collins Ave, Miami Beach, FL 33141, USA',
          latitude: 25.8460686,
          longitude: -80.11969669999999,
        },
        rawSource: RAW_GTADB_RECORDS.L2,
      },
    },
    {
      worldId: 'world.gta6.leonida',
      detail: {
        id: 'place.gtadb.L15',
        kind: 'place',
        title: '?, Washington Beach, Vice Beach',
        subtitle: 'GTADB L15 · name unknown · unconfirmed',
        revision: '1',
        status: 'unknown',
        tags: ['construction'],
        sourceRecordId: 'L15',
        gamePosition: [1973.4422339268026, 1715.5651119095949],
        provenance: {
          origin: 'imported',
          sourceId: 'gtadb',
          sourceRevision: GTADB_COMMIT,
          upstreamId: 'L15',
          attribution: GTADB_ATTRIBUTION,
          independentlyVerified: false,
          status: 'unknown',
          nameStatus: 'unknown',
          verification: 'unconfirmed',
        },
        body: 'Pinned GTADB reference place L15 in Washington Beach, Vice Beach. In-game name is unknown in the source (`?`); tagged `construction`.',
        realWorldCounterpart: {
          name: 'Faena House, 3315 Collins Ave, Miami Beach, FL 33140, USA',
          latitude: 25.8078284,
          longitude: -80.1233677,
        },
        rawSource: RAW_GTADB_RECORDS.L15,
      },
    },
    {
      worldId: 'world.gta6.leonida',
      detail: {
        id: 'place.gtadb.L52',
        kind: 'place',
        title: 'Diamond Sands Hotel, Shore Dr, Ocean Beach, Vice Beach',
        subtitle: 'GTADB L52 · unconfirmed source record',
        revision: '1',
        status: 'unconfirmed',
        tags: ['hotel', 'unconfirmed'],
        sourceRecordId: 'L52',
        gamePosition: [1896.4217545099118, 277.93680572404116],
        provenance: {
          origin: 'imported',
          sourceId: 'gtadb',
          sourceRevision: GTADB_COMMIT,
          upstreamId: 'L52',
          attribution: GTADB_ATTRIBUTION,
          independentlyVerified: false,
          status: 'unconfirmed',
          nameStatus: 'source_reported',
          verification: 'unconfirmed',
        },
        body: 'Pinned GTADB reference place L52 on Shore Dr, Ocean Beach, Vice Beach. Tagged `hotel` and `unconfirmed` in the upstream source.',
        realWorldCounterpart: {
          name: 'Beach Park Hotel, 600 Ocean Dr, Miami Beach, FL 33139, USA',
          latitude: 25.775693,
          longitude: -80.131826,
        },
        rawSource: RAW_GTADB_RECORDS.L52,
      },
    },
    // --- Synthetic Unlocated Place (appears in GraphView, has no MapView spatial feature) ---
    {
      worldId: 'world.gta6.leonida',
      detail: {
        id: 'place.fixture.unlocated-club',
        kind: 'place',
        title: 'Jack of Hearts Club (unlocated)',
        subtitle: 'Synthetic fixture · no map coordinates yet',
        revision: '1',
        status: 'unknown',
        tags: ['unlocated', 'fixture'],
        provenance: { origin: 'fixture', status: 'unknown', attribution: 'Synthetic Tint docs fixture' },
        body: 'Demonstrates that a canonical Place without coordinates still exists in the Social/Knowledge Graph even though it is excluded from spatial map queries.',
      },
    },
    // --- Synthetic Crew Posts ---
    {
      worldId: 'world.gta6.leonida',
      contextId: 'context.crew.alpha',
      detail: {
        id: 'post.demo.landing',
        kind: 'post',
        title: 'This landing went badly',
        subtitle: 'Maya · attached clip · near Vice Regal Hotel (L1)',
        revision: '1',
        authorName: 'Maya',
        createdAt: '2026-12-02T22:15:00Z',
        thumbnailUrl: '/images/gallery-2.svg',
        hasVideo: true,
        tags: ['clip', 'fixture'],
        provenance: { origin: 'fixture', attribution: 'Synthetic crew post (Tint demo)' },
        body: 'Tried to land the seaplane along Washington Beach near Vice Regal Hotel. Local fixture clip attached — click Play clip to preview.',
        attachments: [DEMO_ATTACHMENTS['asset.demo.clip']],
        comments: [
          { id: 'c1', authorName: 'Juno', body: 'Classic Maya. We are never letting you pilot the getaway.', createdAt: '2026-12-02T22:17:00Z' },
          { id: 'c2', authorName: 'Ada', body: 'Pinned this spot so we remember the approach vector.', createdAt: '2026-12-02T22:19:00Z' },
        ],
      },
    },
    {
      worldId: 'world.gta6.leonida',
      contextId: 'context.crew.alpha',
      detail: {
        id: 'post.demo.sunset',
        kind: 'post',
        title: 'Ocean Beach boardwalk scout',
        subtitle: 'Ada · screenshot · near Diamond Sands Hotel (L52)',
        revision: '1',
        authorName: 'Ada',
        createdAt: '2026-12-02T20:40:00Z',
        thumbnailUrl: '/images/gallery-1.svg',
        tags: ['screenshot', 'scout', 'fixture'],
        provenance: { origin: 'fixture', attribution: 'Synthetic crew post (Tint demo)' },
        body: 'Anchored near Shore Dr in Ocean Beach to demonstrate an editable crew post with screenshot attachment.',
        attachments: [DEMO_ATTACHMENTS['asset.demo.screenshot']],
        comments: [
          { id: 'c3', authorName: 'Maya', body: 'Lighting on the boardwalk is unreal.', createdAt: '2026-12-02T20:45:00Z' },
        ],
      },
    },
    // --- Synthetic Crew Objective ---
    {
      worldId: 'world.gta6.leonida',
      contextId: 'context.crew.alpha',
      detail: {
        id: 'objective.demo.meetup',
        kind: 'objective',
        title: 'Meet here next session',
        subtitle: 'Crew Alpha objective · Washington Beach',
        revision: '1',
        status: 'planned',
        tags: ['meetup', 'crew', 'fixture'],
        provenance: { origin: 'fixture', attribution: 'Synthetic crew objective (Tint demo)' },
        body: 'Regroup along Washington Beach near Aichi (L2) before heading south toward Ocean Beach.',
      },
    },
    // --- Synthetic Drawing Element ---
    {
      worldId: 'world.gta6.leonida',
      contextId: 'context.crew.alpha',
      detail: {
        id: 'drawing.demo.route-arrow',
        kind: 'drawing',
        title: 'Coastal approach sketch',
        subtitle: 'Drawn arrow · non-semantic sketch',
        revision: '1',
        authorName: 'Ada',
        createdAt: '2026-12-02T22:25:00Z',
        tags: ['drawing', 'arrow'],
        provenance: { origin: 'authored' },
        body: 'Freeform arrow sketched on the map. Remains a visual drawing until explicitly promoted to a semantic TravelConnection.',
      },
    },
    // --- Provenance Source Snapshot Node (for Social/Knowledge Graph) ---
    {
      worldId: 'world.gta6.leonida',
      detail: {
        id: 'source.gtadb.snapshot',
        kind: 'source_snapshot',
        title: 'GTADB Snapshot c47b7afd',
        subtitle: 'Pinned upstream landmark & day-tile source (CC BY 4.0)',
        revision: '1',
        tags: ['provenance', 'gtadb'],
        provenance: {
          origin: 'imported',
          sourceId: 'gtadb',
          sourceRevision: GTADB_COMMIT,
          attribution: GTADB_ATTRIBUTION,
        },
        body: 'Immutable source snapshot tying imported Place records and registered day tiles back to upstream commit c47b7afd83b5578cfd4a8ecda4cb38684eeab658.',
      },
    },
    // --- Dot-Grid Canvas Fixture ---
    {
      worldId: 'world.canvas.scratch',
      contextId: 'context.crew.alpha',
      detail: {
        id: 'post.dotgrid.note1',
        kind: 'post',
        title: 'Heist Roles & Gear Checklist',
        subtitle: 'Canvas card · Dot-grid template',
        revision: '1',
        authorName: 'Ada',
        createdAt: '2026-12-03T18:00:00Z',
        provenance: { origin: 'fixture' },
        body: 'Demonstrates the reusable dot-grid Canvas template using the exact same Canvas host, commands, and inspector without requiring game map imagery.',
      },
    },
    // --- Campaign Tavern Upper Floor (Player vs GM Secret) ---
    {
      worldId: 'world.campaign.oakhaven',
      contextId: 'context.campaign.party1',
      detail: {
        id: 'actor.campaign.bard',
        kind: 'actor',
        title: 'Lyra (Party Bard)',
        subtitle: 'Token occurrence · Upper landing',
        revision: '1',
        provenance: { origin: 'authored' },
        body: 'Keeping watch from the upper balcony overlooking the common room.',
      },
    },
    {
      worldId: 'world.campaign.oakhaven',
      contextId: 'context.campaign.party1',
      gmOnly: true,
      detail: {
        id: 'secret.campaign.trapdoor',
        kind: 'secret',
        title: 'Hidden Smuggler Trapdoor (GM Only)',
        subtitle: 'Filtered out before player snapshots, counts & events',
        revision: '1',
        tags: ['gm-only', 'secret'],
        provenance: { origin: 'authored' },
        body: 'Leads down to the cellar vault. Never sent to `campaign.player` — switch principal to compare.',
      },
    },
  ]

  const spatial: SeedSpatialRecord[] = [
    // GTA VI Map — 4 Exact Pinned GTADB Places (read-only)
    {
      id: 'item.gta6.place.L1',
      viewId: 'gta6.map',
      entityId: 'place.gtadb.L1',
      layerId: 'places',
      symbol: 'place',
      recordId: 'L1',
      shortLabel: 'Vice Regal Hotel',
      label: 'Vice Regal Hotel, Washington Beach, Vice Beach',
      badge: 'L1',
      movable: false,
      spatialRef: {
        kind: 'feature',
        featureId: 'feature.gtadb.L1',
        revision: '1',
        frameRef: gtadbFrame,
        partitionId: 'overworld',
        geometry: { kind: 'point', position: [1409.40126306379, 2803.2135475894142] },
      },
    },
    {
      id: 'item.gta6.place.L2',
      viewId: 'gta6.map',
      entityId: 'place.gtadb.L2',
      layerId: 'places',
      symbol: 'place',
      recordId: 'L2',
      shortLabel: 'Aichi',
      label: 'Aichi, Washington Beach, Vice Beach',
      badge: 'L2',
      movable: false,
      spatialRef: {
        kind: 'feature',
        featureId: 'feature.gtadb.L2',
        revision: '1',
        frameRef: gtadbFrame,
        partitionId: 'overworld',
        geometry: { kind: 'point', position: [1491.644642010651, 2633.3023385608108] },
      },
    },
    {
      id: 'item.gta6.place.L15',
      viewId: 'gta6.map',
      entityId: 'place.gtadb.L15',
      layerId: 'places',
      symbol: 'place',
      recordId: 'L15',
      shortLabel: 'Unnamed place · L15',
      label: '?, Washington Beach, Vice Beach',
      badge: 'L15 · unknown',
      movable: false,
      spatialRef: {
        kind: 'feature',
        featureId: 'feature.gtadb.L15',
        revision: '1',
        frameRef: gtadbFrame,
        partitionId: 'overworld',
        geometry: { kind: 'point', position: [1973.4422339268026, 1715.5651119095949] },
      },
    },
    {
      id: 'item.gta6.place.L52',
      viewId: 'gta6.map',
      entityId: 'place.gtadb.L52',
      layerId: 'places',
      symbol: 'place',
      recordId: 'L52',
      shortLabel: 'Diamond Sands Hotel',
      label: 'Diamond Sands Hotel, Shore Dr, Ocean Beach, Vice Beach',
      badge: 'L52 · unconfirmed',
      movable: false,
      spatialRef: {
        kind: 'feature',
        featureId: 'feature.gtadb.L52',
        revision: '1',
        frameRef: gtadbFrame,
        partitionId: 'overworld',
        geometry: { kind: 'point', position: [1896.4217545099118, 277.93680572404116] },
      },
    },
    // GTA VI Map — Editable Synthetic Crew Posts
    {
      id: 'item.gta6.anchor.landing',
      viewId: 'gta6.map',
      entityId: 'post.demo.landing',
      layerId: 'posts',
      symbol: 'post',
      shortLabel: 'This landing went badly',
      label: 'This landing went badly',
      badge: 'Clip',
      movable: true,
      contextId: 'context.crew.alpha',
      spatialRef: {
        kind: 'anchor',
        anchorId: 'anchor.demo.landing',
        revision: '1',
        frameRef: gtadbFrame,
        partitionId: 'overworld',
        geometry: { kind: 'point', position: [1080, 2940] },
        targetPlaceId: 'place.gtadb.L1',
      },
    },
    {
      id: 'item.gta6.anchor.sunset',
      viewId: 'gta6.map',
      entityId: 'post.demo.sunset',
      layerId: 'posts',
      symbol: 'post',
      shortLabel: 'Ocean Beach scout',
      label: 'Ocean Beach boardwalk scout',
      badge: 'Photo',
      movable: true,
      contextId: 'context.crew.alpha',
      spatialRef: {
        kind: 'anchor',
        anchorId: 'anchor.demo.sunset',
        revision: '1',
        frameRef: gtadbFrame,
        partitionId: 'overworld',
        geometry: { kind: 'point', position: [2220, 560] },
        targetPlaceId: 'place.gtadb.L52',
      },
    },
    // Context-isolation guard: another playthrough's anchor (never leaks into context.crew.alpha)
    {
      id: 'item.gta6.anchor.other-context',
      viewId: 'gta6.map',
      entityId: 'post.demo.landing',
      layerId: 'posts',
      symbol: 'post',
      label: 'Other playthrough anchor (must not leak)',
      movable: false,
      contextId: 'context.crew.beta',
      spatialRef: {
        kind: 'anchor',
        anchorId: 'anchor.demo.other-context',
        revision: '1',
        frameRef: gtadbFrame,
        partitionId: 'overworld',
        geometry: { kind: 'point', position: [1409.40126306379, 2803.2135475894142] },
      },
    },
    // GTA VI Map — Editable Crew Objective
    {
      id: 'item.gta6.anchor.meetup',
      viewId: 'gta6.map',
      entityId: 'objective.demo.meetup',
      layerId: 'objectives',
      symbol: 'objective',
      shortLabel: 'Meet here next session',
      label: 'Meet here next session',
      badge: 'planned',
      movable: true,
      contextId: 'context.crew.alpha',
      spatialRef: {
        kind: 'anchor',
        anchorId: 'anchor.demo.meetup',
        revision: '1',
        frameRef: gtadbFrame,
        partitionId: 'overworld',
        geometry: { kind: 'point', position: [1180, 2240] },
        targetPlaceId: 'place.gtadb.L2',
      },
    },
    // GTA VI Map — Initial Drawing Arrow
    {
      id: 'item.gta6.drawing.route',
      viewId: 'gta6.map',
      entityId: 'drawing.demo.route-arrow',
      layerId: 'drawings',
      symbol: 'drawing',
      label: 'Coastal approach sketch',
      movable: false,
      contextId: 'context.crew.alpha',
      spatialRef: {
        kind: 'drawing',
        drawingId: 'drawing.demo.route-arrow',
        revision: '1',
        frameRef: gtadbFrame,
        partitionId: 'overworld',
        geometry: {
          kind: 'line_string',
          positions: [
            [1080, 2900],
            [1160, 2560],
            [1200, 2280],
          ],
        },
        style: { kind: 'arrow', label: 'Approach' },
      },
    },
    // Dot-Grid Canvas
    {
      id: 'item.dotgrid.note1',
      viewId: 'dotgrid.canvas',
      entityId: 'post.dotgrid.note1',
      layerId: 'posts',
      symbol: 'post',
      shortLabel: 'Heist Roles',
      label: 'Heist Roles & Gear Checklist',
      movable: true,
      contextId: 'context.crew.alpha',
      spatialRef: {
        kind: 'anchor',
        anchorId: 'anchor.dotgrid.note1',
        revision: '1',
        frameRef: dotFrame,
        partitionId: 'board',
        geometry: { kind: 'point', position: [440, 320] },
      },
    },
    // Campaign Tavern Upper Floor
    {
      id: 'item.tavern.bard',
      viewId: 'campaign.tavern.upper',
      entityId: 'actor.campaign.bard',
      layerId: 'actors',
      symbol: 'occurrence',
      shortLabel: 'Lyra',
      label: 'Lyra (Bard)',
      movable: false,
      contextId: 'context.campaign.party1',
      spatialRef: {
        kind: 'occurrence',
        occurrenceId: 'occ.tavern.bard',
        revision: '1',
        frameRef: tavernFrame,
        partitionId: 'tavern-upper',
        geometry: { kind: 'point', position: [35, 30] },
      },
    },
    {
      id: 'item.tavern.secret',
      viewId: 'campaign.tavern.upper',
      entityId: 'secret.campaign.trapdoor',
      layerId: 'secrets',
      symbol: 'secret',
      shortLabel: 'Trapdoor (GM)',
      label: 'Hidden Smuggler Trapdoor',
      badge: 'GM only',
      movable: false,
      contextId: 'context.campaign.party1',
      gmOnly: true,
      spatialRef: {
        kind: 'feature',
        featureId: 'feature.tavern.trapdoor',
        revision: '1',
        frameRef: tavernFrame,
        partitionId: 'tavern-upper',
        geometry: { kind: 'point', position: [85, 55] },
      },
    },
  ]

  // Independent LayoutPlacements for GTA VI Social & Knowledge Graph
  const layouts: SeedLayoutRecord[] = [
    {
      id: 'graph.node.post.landing',
      viewId: 'gta6.graph',
      entityId: 'post.demo.landing',
      layerId: 'posts',
      placement: { placementId: 'pl.post.landing', revision: '1', position: [60, 60], size: { width: 220, height: 84 } },
    },
    {
      id: 'graph.node.post.sunset',
      viewId: 'gta6.graph',
      entityId: 'post.demo.sunset',
      layerId: 'posts',
      placement: { placementId: 'pl.post.sunset', revision: '1', position: [60, 190], size: { width: 220, height: 84 } },
    },
    {
      id: 'graph.node.objective.meetup',
      viewId: 'gta6.graph',
      entityId: 'objective.demo.meetup',
      layerId: 'objectives',
      placement: { placementId: 'pl.obj.meetup', revision: '1', position: [60, 320], size: { width: 220, height: 84 } },
    },
    {
      id: 'graph.node.place.L1',
      viewId: 'gta6.graph',
      entityId: 'place.gtadb.L1',
      layerId: 'places',
      placement: { placementId: 'pl.place.L1', revision: '1', position: [380, 60], size: { width: 230, height: 84 } },
    },
    {
      id: 'graph.node.place.L2',
      viewId: 'gta6.graph',
      entityId: 'place.gtadb.L2',
      layerId: 'places',
      placement: { placementId: 'pl.place.L2', revision: '1', position: [380, 175], size: { width: 230, height: 84 } },
    },
    {
      id: 'graph.node.place.L15',
      viewId: 'gta6.graph',
      entityId: 'place.gtadb.L15',
      layerId: 'places',
      placement: { placementId: 'pl.place.L15', revision: '1', position: [380, 290], size: { width: 230, height: 84 } },
    },
    {
      id: 'graph.node.place.L52',
      viewId: 'gta6.graph',
      entityId: 'place.gtadb.L52',
      layerId: 'places',
      placement: { placementId: 'pl.place.L52', revision: '1', position: [380, 405], size: { width: 230, height: 84 } },
    },
    {
      id: 'graph.node.place.unlocated',
      viewId: 'gta6.graph',
      entityId: 'place.fixture.unlocated-club',
      layerId: 'places',
      unlocated: true,
      placement: { placementId: 'pl.place.unlocated', revision: '1', position: [700, 320], size: { width: 230, height: 84 } },
    },
    {
      id: 'graph.node.source.gtadb',
      viewId: 'gta6.graph',
      entityId: 'source.gtadb.snapshot',
      layerId: 'sources',
      placement: { placementId: 'pl.source.gtadb', revision: '1', position: [700, 160], size: { width: 230, height: 84 } },
    },
  ]

  const relations: RelationSummary[] = [
    { id: 'rel.1', predicate: 'about_place', fromEntityId: 'post.demo.landing', toEntityId: 'place.gtadb.L1', provenance: { origin: 'fixture' } },
    { id: 'rel.2', predicate: 'about_place', fromEntityId: 'post.demo.sunset', toEntityId: 'place.gtadb.L52', provenance: { origin: 'fixture' } },
    { id: 'rel.3', predicate: 'targets_place', fromEntityId: 'objective.demo.meetup', toEntityId: 'place.gtadb.L2', provenance: { origin: 'fixture' } },
    { id: 'rel.4', predicate: 'derived_from', fromEntityId: 'place.gtadb.L1', toEntityId: 'source.gtadb.snapshot', provenance: { origin: 'imported', sourceId: 'gtadb', sourceRevision: GTADB_COMMIT } },
    { id: 'rel.5', predicate: 'derived_from', fromEntityId: 'place.gtadb.L2', toEntityId: 'source.gtadb.snapshot', provenance: { origin: 'imported', sourceId: 'gtadb', sourceRevision: GTADB_COMMIT } },
    { id: 'rel.6', predicate: 'derived_from', fromEntityId: 'place.gtadb.L15', toEntityId: 'source.gtadb.snapshot', provenance: { origin: 'imported', sourceId: 'gtadb', sourceRevision: GTADB_COMMIT } },
    { id: 'rel.7', predicate: 'derived_from', fromEntityId: 'place.gtadb.L52', toEntityId: 'source.gtadb.snapshot', provenance: { origin: 'imported', sourceId: 'gtadb', sourceRevision: GTADB_COMMIT } },
  ]

  const progress: ObjectiveProgress[] = [
    {
      objectiveId: 'objective.demo.meetup',
      ownerRef: { kind: 'group', id: 'group.crew.alpha', label: 'Crew Alpha (Shared)' },
      contextId: 'context.crew.alpha',
      state: 'planned',
      revision: '1',
      updatedBy: 'Ada',
      updatedAt: '2026-12-02T22:20:00Z',
    },
    {
      objectiveId: 'objective.demo.meetup',
      ownerRef: { kind: 'individual', id: 'crew.editor', label: 'My Progress' },
      contextId: 'context.crew.alpha',
      state: 'active',
      revision: '1',
      updatedBy: 'You',
      updatedAt: '2026-12-03T10:00:00Z',
    },
  ]

  return { entities, spatial, layouts, relations, progress }
}

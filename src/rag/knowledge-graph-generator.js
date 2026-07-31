import { logger } from '../utils/logger.js';

// Dynamic knowledge graph generator for uploaded documents
export const knowledgeGraphGenerator = {
  /**
   * Extract entities and relationships from document content
   * Uses simple NLP to identify key concepts and their connections
   */
  async generateGraphFromDocument(content, fileName) {
    try {
      logger.info('Generating knowledge graph from document', { fileName });

      const entities = this.extractEntities(content);
      const relationships = this.extractRelationships(content, entities);
      const communities = this.detectCommunities(entities, relationships);

      const graphData = {
        nodes: entities.map(e => ({
          id: e.id,
          label: e.text,
          type: e.type,
          frequency: e.frequency,
          color: this.getColorForType(e.type),
          size: 25 + (e.frequency * 5),
          community: this.findCommunityForNode(e.id, communities)
        })),
        edges: relationships.map((r, idx) => ({
          id: `edge_${idx}`,
          from: r.source,
          to: r.target,
          label: r.type,
          weight: r.confidence
        })),
        communities: communities,
        metadata: {
          fileName,
          generatedAt: new Date().toISOString(),
          totalNodes: entities.length,
          totalEdges: relationships.length,
          totalCommunities: communities.length
        }
      };

      return graphData;
    } catch (error) {
      logger.error('Knowledge graph generation error', { error: error.message });
      throw error;
    }
  },

  /**
   * Extract key entities/concepts from text
   * Identifies nouns, key phrases, and domain concepts
   */
  extractEntities(content) {
    const sentences = content.split(/[.!?]\s+/);
    const entityMap = new Map();

    // Simple entity extraction - find capitalized phrases and repeated terms
    const capitalizedPattern = /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*/g;
    const technicalTerms = this.extractTechnicalTerms(content);

    sentences.forEach(sentence => {
      const matches = sentence.match(capitalizedPattern) || [];
      matches.forEach(match => {
        const key = match.toLowerCase();
        if (!entityMap.has(key)) {
          entityMap.set(key, {
            id: `node_${entityMap.size}`,
            text: match,
            type: this.classifyEntity(match, sentence),
            frequency: 0
          });
        }
        const entity = entityMap.get(key);
        entity.frequency++;
      });
    });

    // Add technical terms
    technicalTerms.forEach(term => {
      const key = term.toLowerCase();
      if (!entityMap.has(key)) {
        entityMap.set(key, {
          id: `node_${entityMap.size}`,
          text: term,
          type: 'technical',
          frequency: 1
        });
      }
    });

    return Array.from(entityMap.values()).filter(e => e.frequency >= 1).sort((a, b) => b.frequency - a.frequency).slice(0, 50);
  },

  /**
   * Extract technical terms (common domain-specific words)
   */
  extractTechnicalTerms(content) {
    const technicalKeywords = [
      'API', 'database', 'server', 'client', 'authentication', 'encryption',
      'monitoring', 'performance', 'latency', 'throughput', 'optimization',
      'visualization', 'dashboard', 'analytics', 'metrics', 'tracing',
      'logging', 'debugging', 'testing', 'deployment', 'infrastructure',
      'cloud', 'container', 'microservice', 'architecture', 'framework',
      'library', 'module', 'component', 'feature', 'functionality'
    ];

    const found = [];
    technicalKeywords.forEach(keyword => {
      const regex = new RegExp(`\\b${keyword}\\b`, 'gi');
      if (regex.test(content)) {
        found.push(keyword);
      }
    });

    return found;
  },

  /**
   * Classify entity type based on context
   */
  classifyEntity(text, context) {
    const lowerText = text.toLowerCase();

    if (/person|author|developer|user|admin|manager/i.test(lowerText)) return 'person';
    if (/company|organization|team|group/i.test(lowerText)) return 'organization';
    if (/api|database|service|system|application|tool|framework|library/i.test(lowerText)) return 'technical';
    if (/concept|feature|property|attribute|method|function/i.test(lowerText)) return 'concept';
    if (/process|workflow|pipeline|flow|step|phase/i.test(lowerText)) return 'process';

    // Default based on sentence context
    if (context.includes('is') || context.includes('provides') || context.includes('includes')) {
      return 'concept';
    }

    return 'general';
  },

  /**
   * Extract relationships between entities
   */
  extractRelationships(content, entities) {
    const relationships = [];
    const entityTexts = entities.map(e => e.text.toLowerCase());
    const sentences = content.split(/[.!?]\s+/);

    const relationshipPatterns = [
      { pattern: /(\w+)\s+(?:is|are|was|were)\s+(\w+)/gi, type: 'is' },
      { pattern: /(\w+)\s+(?:uses|uses|utilizes|implements)\s+(\w+)/gi, type: 'uses' },
      { pattern: /(\w+)\s+(?:provides|offers|gives)\s+(\w+)/gi, type: 'provides' },
      { pattern: /(\w+)\s+(?:connects|links|integrates|communicates)\s+(?:with|to)\s+(\w+)/gi, type: 'connects' },
      { pattern: /(?:between|among)\s+(\w+)\s+and\s+(\w+)/gi, type: 'relates' },
      { pattern: /(\w+)\s+(?:includes|contains|has)\s+(\w+)/gi, type: 'contains' }
    ];

    sentences.forEach((sentence, sentenceIdx) => {
      const sentenceLower = sentence.toLowerCase();

      // Extract co-occurring entities
      const cooccurrences = [];
      entities.forEach((entity1, i) => {
        if (sentenceLower.includes(entity1.text.toLowerCase())) {
          entities.forEach((entity2, j) => {
            if (i < j && sentenceLower.includes(entity2.text.toLowerCase())) {
              cooccurrences.push({ source: entity1.id, target: entity2.id, type: 'cooccurs' });
            }
          });
        }
      });

      // Apply pattern matching
      relationshipPatterns.forEach(({ pattern, type }) => {
        let match;
        while ((match = pattern.exec(sentence)) !== null) {
          const sourceEntity = entities.find(e => e.text.toLowerCase().includes(match[1].toLowerCase()));
          const targetEntity = entities.find(e => e.text.toLowerCase().includes(match[2].toLowerCase()));

          if (sourceEntity && targetEntity && sourceEntity.id !== targetEntity.id) {
            relationships.push({
              source: sourceEntity.id,
              target: targetEntity.id,
              type: type,
              confidence: 0.8
            });
          }
        }
      });

      relationships.push(...cooccurrences);
    });

    // Deduplicate relationships
    const uniqueRelationships = [];
    const seen = new Set();
    relationships.forEach(r => {
      const key = [r.source, r.target, r.type].join(':');
      if (!seen.has(key)) {
        seen.add(key);
        uniqueRelationships.push(r);
      }
    });

    return uniqueRelationships.slice(0, 100); // Limit to top 100 relationships
  },

  /**
   * Detect communities (clusters) in the graph
   */
  detectCommunities(entities, relationships) {
    // Simple community detection using connected components
    const adjacencyList = new Map();

    entities.forEach(e => {
      adjacencyList.set(e.id, []);
    });

    relationships.forEach(r => {
      if (adjacencyList.has(r.source)) {
        adjacencyList.get(r.source).push(r.target);
      }
      if (adjacencyList.has(r.target)) {
        adjacencyList.get(r.target).push(r.source);
      }
    });

    const visited = new Set();
    const communities = [];

    for (const nodeId of adjacencyList.keys()) {
      if (!visited.has(nodeId)) {
        const community = this.bfs(nodeId, adjacencyList, visited);
        if (community.length > 0) {
          communities.push(community);
        }
      }
    }

    return communities.map((community, idx) => ({
      id: idx,
      nodes: community,
      size: community.length
    }));
  },

  /**
   * BFS to find connected component
   */
  bfs(startNode, adjacencyList, visited) {
    const queue = [startNode];
    const component = [];

    while (queue.length > 0) {
      const node = queue.shift();

      if (visited.has(node)) continue;

      visited.add(node);
      component.push(node);

      const neighbors = adjacencyList.get(node) || [];
      neighbors.forEach(neighbor => {
        if (!visited.has(neighbor)) {
          queue.push(neighbor);
        }
      });
    }

    return component;
  },

  /**
   * Get color for entity type
   */
  getColorForType(type) {
    const colors = {
      person: '#FF6B6B',
      organization: '#4ECDC4',
      technical: '#45B7D1',
      concept: '#FFA07A',
      process: '#98D8C8',
      general: '#B4A7D6'
    };
    return colors[type] || '#95A5A6';
  },

  /**
   * Find which community a node belongs to
   */
  findCommunityForNode(nodeId, communities) {
    for (let i = 0; i < communities.length; i++) {
      if (communities[i].nodes.includes(nodeId)) {
        return i;
      }
    }
    return -1;
  },

  /**
   * Generate HTML visualization for the graph
   */
  generateHTML(graphData) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Document Knowledge Graph - ${graphData.metadata.fileName}</title>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/vis/4.21.0/vis.min.js"></script>
    <link href="https://cdnjs.cloudflare.com/ajax/libs/vis/4.21.0/vis.min.css" rel="stylesheet" type="text/css" />
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: #f5f7fa;
        }

        .container {
            display: flex;
            height: 100vh;
        }

        #network {
            flex: 1;
            background: white;
        }

        .sidebar {
            width: 320px;
            background: white;
            border-left: 1px solid #e5e7eb;
            overflow-y: auto;
            padding: 20px;
            box-shadow: -2px 0 10px rgba(0,0,0,0.05);
        }

        .sidebar h2 {
            color: #1f2937;
            font-size: 18px;
            margin-bottom: 20px;
            border-bottom: 2px solid #2563eb;
            padding-bottom: 10px;
        }

        .stat {
            background: #f0f4f8;
            padding: 12px;
            margin-bottom: 12px;
            border-radius: 6px;
            font-size: 13px;
        }

        .stat-label {
            color: #6b7280;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 4px;
        }

        .stat-value {
            color: #2563eb;
            font-size: 24px;
            font-weight: 700;
        }

        .info-panel {
            margin-top: 20px;
            padding-top: 20px;
            border-top: 1px solid #e5e7eb;
        }

        .info-panel h3 {
            font-size: 14px;
            color: #374151;
            margin-bottom: 10px;
            font-weight: 600;
        }

        .entity-list {
            font-size: 12px;
            line-height: 1.6;
        }

        .entity-item {
            padding: 8px;
            margin: 4px 0;
            background: #f9fafb;
            border-left: 3px solid #2563eb;
            border-radius: 2px;
            cursor: pointer;
            transition: all 0.2s;
        }

        .entity-item:hover {
            background: #f0f4f8;
            padding-left: 12px;
        }

        .entity-type {
            font-size: 10px;
            color: #9ca3af;
            font-weight: 600;
            text-transform: uppercase;
            margin-top: 2px;
        }

        .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 20px;
            border-bottom: 1px solid #e5e7eb;
        }

        .header h1 {
            font-size: 16px;
            margin-bottom: 4px;
        }

        .header p {
            font-size: 12px;
            opacity: 0.9;
        }

        .legend {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 8px;
            margin-top: 20px;
            padding-top: 20px;
            border-top: 1px solid #e5e7eb;
            font-size: 12px;
        }

        .legend-item {
            display: flex;
            align-items: center;
            gap: 6px;
        }

        .legend-color {
            width: 16px;
            height: 16px;
            border-radius: 50%;
        }
    </style>
</head>
<body>
    <div class="container">
        <div id="network"></div>
        <div class="sidebar">
            <div class="header">
                <h1>📊 Knowledge Graph</h1>
                <p>${graphData.metadata.fileName}</p>
            </div>

            <div class="stat">
                <div class="stat-label">Entities Found</div>
                <div class="stat-value">${graphData.metadata.totalNodes}</div>
            </div>

            <div class="stat">
                <div class="stat-label">Relationships</div>
                <div class="stat-value">${graphData.metadata.totalEdges}</div>
            </div>

            <div class="stat">
                <div class="stat-label">Communities</div>
                <div class="stat-value">${graphData.metadata.totalCommunities}</div>
            </div>

            <div class="legend">
                <div class="legend-item">
                    <div class="legend-color" style="background: #FF6B6B;"></div>
                    <span>Person</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color" style="background: #4ECDC4;"></div>
                    <span>Organization</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color" style="background: #45B7D1;"></div>
                    <span>Technical</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color" style="background: #FFA07A;"></div>
                    <span>Concept</span>
                </div>
            </div>

            <div class="info-panel">
                <h3>Top Entities</h3>
                <div class="entity-list">
                    ${graphData.nodes
                      .sort((a, b) => b.frequency - a.frequency)
                      .slice(0, 10)
                      .map(
                        n => `
                        <div class="entity-item">
                            <div>${n.label}</div>
                            <div class="entity-type">${n.type}</div>
                        </div>
                    `
                      )
                      .join('')}
                </div>
            </div>
        </div>
    </div>

    <script type="text/javascript">
        const nodesData = ${JSON.stringify(graphData.nodes)};
        const edgesData = ${JSON.stringify(graphData.edges)};

        const nodes = new vis.DataSet(nodesData.map(n => ({
            id: n.id,
            label: n.label,
            color: n.color,
            size: n.size,
            title: n.label + ' (' + n.type + ')'
        })));

        const edges = new vis.DataSet(edgesData.map(e => ({
            from: e.from,
            to: e.to,
            label: e.label,
            width: e.weight * 3,
            font: { size: 10 }
        })));

        const container = document.getElementById('network');
        const data = { nodes: nodes, edges: edges };
        const options = {
            physics: {
                enabled: true,
                forceAtlas2Based: {
                    gravitationalConstant: -60,
                    centralGravity: 0.005,
                    springLength: 120,
                    springConstant: 0.08,
                    damping: 0.4,
                    avoidOverlap: 0.8
                },
                stabilization: { iterations: 200, fit: true }
            },
            interaction: {
                hover: true,
                tooltipDelay: 100,
                hideEdgesOnDrag: true
            },
            nodes: { shape: 'dot', borderWidth: 2 },
            edges: { smooth: { type: 'continuous', roundness: 0.2 }, selectionWidth: 3 }
        };

        const network = new vis.Network(container, data, options);
        network.once('stabilizationIterationsDone', () => {
            network.setOptions({ physics: { enabled: false } });
        });
    </script>
</body>
</html>`;
  }
};

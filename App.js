
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StatusBar,
  ActivityIndicator,
  Linking,
  AppState,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API = 'https://api.aeonmedia.co/graphql';
const REFRESH_INTERVAL = 6 * 60 * 60 * 1000;
const LAST_UPDATE_KEY = 'aeon_last_successful_update';
const LAST_GLOBAL_UPDATE_KEY = 'aeon_last_global_successful_update';
const GLOBAL_CHECKPOINT_KEY = 'aeon_global_sync_checkpoint';

const collections = [
  { name: 'Philosophy', number: '01', topics: 19, color: '#DCECF8', description: 'Essays and videos on philosophy, the history of ideas, ethics and life’s big questions.' },
  { name: 'Science', number: '02', topics: 24, color: '#E8E9F7', description: 'Essays and videos exploring physics, evolution, cosmology and other frontiers in science.' },
  { name: 'Psychology', number: '03', topics: 25, color: '#E5F0EA', description: 'Essays and videos offering insights into the self, relationships, cognition and neuroscience.' },
  { name: 'Society', number: '04', topics: 31, color: '#F5EBDD', description: 'Essays and videos on social issues, history, political life and the future.' },
  { name: 'Culture', number: '05', topics: 15, color: '#EEE8F5', description: 'Essays and videos on the arts, literature, travel, rituals and celebrations.' },
];

const societyTopics = [
  ['Animals and humans',79],['Anthropology',105],['Archaeology',47],
  ['Automation and robotics',18],['Cities',50],['Demography and migration',66],
  ['Economic history',65],['Economics',99],['Education',59],
  ['Environmental history',29],['Fairness and equality',65],
  ['Future of technology',71],['Gender',96],['Global history',91],
  ['History',186],['History of technology',68],['Human rights and justice',200],
  ['Information and communication',87],['Making',28],['Nations and empires',128],
  ['Politics and government',190],['Poverty and development',55],
  ['Progress and modernity',78],['Public health',54],['Race and ethnicity',52],
  ['Religion',105],['The ancient world',62],['The environment',128],
  ['The future',57],['War and peace',122],['Work',70],
].map(([name,count]) => ({name,count}));

const makeTopics = names => names.map(name => ({name,count:0}));

const philosophyTopics = makeTopics([
  'Beauty and Aesthetics','Bioethics','Comparative Philosophy',
  'Cosmopolitanism','Death','Ethics','History of Ideas','Knowledge',
  'Logic and Probability','Meaning and the Good Life','Metaphysics',
  'Philosophy of Language','Philosophy of Mind','Philosophy of Religion',
  'Philosophy of Science','Political Philosophy','Thinkers and Theories',
  'Values and Beliefs','Virtues and Vices',
]);

const scienceTopics = makeTopics([
  'Astronomy','Biology','Biotechnology','Chemistry','Complexity',
  'Computing and Artificial Intelligence','Cosmology','Deep Time',
  'Earth Science and Climate','Ecology and Environmental Sciences',
  'Engineering','Evolution','Genetics','History of Science',
  'Human Evolution','Human Reproduction','Illness and Disease',
  'Mathematics','Medicine','Oceans and Water','Palaeontology',
  'Physics','Quantum Theory','Space Exploration',
]);

const psychologyTopics = makeTopics([
  'Addiction','Ageing and Death','Childhood and Adolescence',
  'Cognition and Intelligence','Consciousness and Altered States',
  'Family Life','Gender and Identity','Language and Linguistics',
  'Life Stages','Love and Friendship','Mental Health','Mood and Emotion',
  'Neurodiversity','Neuroscience','Personality','Pleasure and Pain',
  'Psychiatry and Psychotherapy','Self-improvement','Sex and Sexuality',
  'Sleep and Dreams','Social Psychology','Spirituality',
  'Teaching and Learning','Technology and the Self','Wellbeing',
]);

const cultureTopics = makeTopics([
  'Architecture','Art','Biography and memoir','Dance and theatre',
  'Design and fashion','Film and visual culture','Food and drink',
  'Home','Music','Nature and landscape','Rituals and celebrations',
  'Sports and games','Stories and literature','Subcultures','Travel',
]);

const topicCollections = {
  Philosophy: philosophyTopics,
  Science: scienceTopics,
  Psychology: psychologyTopics,
  Society: societyTopics,
  Culture: cultureTopics,
};

const collectionSlugs = {
  Philosophy: 'philosophy',
  Science: 'science',
  Psychology: 'psychology',
  Society: 'society',
  Culture: 'culture',
};

const topicSlugOverrides = {
  'Beauty and Aesthetics': 'beauty-aesthetics',
  'Meaning and the Good Life': 'meaning-the-good-life',
  'Values and Beliefs': 'values-beliefs',
  'Computing and Artificial Intelligence': 'computing-artificial-intelligence',
  'Ecology and Environmental Sciences': 'ecology-environmental-sciences',
  'Illness and Disease': 'illness-disease',
  'Childhood and Adolescence': 'childhood-adolescence',
  'Cognition and Intelligence': 'cognition-intelligence',
  'Consciousness and Altered States': 'consciousness-altered-states',
  'Love and Friendship': 'love-and-friendship',
  'Mood and Emotion': 'mood-and-emotion',
  'Psychiatry and Psychotherapy': 'psychiatry-and-psychotherapy',
  'Technology and the Self': 'technology-and-the-self',
  'Automation and robotics': 'automation-robotics',
  'Demography and migration': 'demography-migration',
  'Fairness and equality': 'fairness-equality',
  'Human rights and justice': 'human-rights-and-justice',
  'Politics and government': 'politics-government',
  'Poverty and development': 'poverty-development',
  'Progress and modernity': 'progress-and-modernity',
  'Dance and theatre': 'dance-theatre',
  'Design and fashion': 'design-and-fashion',
  'Food and drink': 'food-drink',
  'Rituals and celebrations': 'rituals-and-celebrations',
  'Sports and games': 'sports-and-games',
  'Stories and literature': 'stories-and-literature',
};

const topicSlug = name =>
  topicSlugOverrides[name] ||
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const getTopicUrl = (collection, topic) =>
  `https://aeon.co/${collectionSlugs[collection.name]}/${topicSlug(topic.name)}`;

const cacheKey = (collection, topic) =>
  `aeon_topic_${collectionSlugs[collection.name]}_${topicSlug(topic.name)}`;

const getTopicKey = (collection, topic) =>
  `${collectionSlugs[collection.name]}_${topicSlug(topic.name)}`;

function deduplicateContent(items) {
  const unique = new Map();

  items.forEach(item => {
    const key = item.id || item.slug;
    if (key) unique.set(String(key), item);
  });

  return Array.from(unique.values());
}

async function fetchTopicContent(topic) {
  const query = `
    query getAeonTopicArticles(
      $slug: String!,
      $sortField: ArticleSortEnum = published_at,
      $afterCursor: String
    ) {
      topic(slug: $slug, site: aeon) {
        articles(
          after: $afterCursor,
          first: 24,
          sort: { field: $sortField, order: desc }
        ) {
          nodes {
            id
            title
            slug
            type
            publishedAt
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    }
  `;

  let all = [];
  let cursor = null;
  let hasNext = true;

  while (hasNext) {
    const response = await fetch(API, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        query,
        variables: {
          slug: topicSlug(topic.name),
          afterCursor: cursor,
        },
      }),
    });

    if (!response.ok) {
      throw new Error('Network error. Please try again.');
    }

    const json = await response.json();

    if (json.errors) {
      throw new Error(json.errors[0].message);
    }

    const connection = json.data?.topic?.articles;

    if (!connection) {
      throw new Error('Unable to retrieve topic content.');
    }

    all = all.concat(
      (connection.nodes || []).filter(item =>
        item.type === 'essay' || item.type === 'video'
      )
    );

    hasNext = connection.pageInfo?.hasNextPage || false;
    cursor = connection.pageInfo?.endCursor || null;

    if (hasNext && !cursor) {
      throw new Error('Pagination cursor missing.');
    }
  }

  return deduplicateContent(all);
}

function formatDate(dateValue) {
  if (!dateValue) return 'Date unavailable';

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return 'Date unavailable';

  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatUpdateTime(timestamp) {
  if (!timestamp) return 'Not updated yet';

  return new Date(Number(timestamp)).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return 'Calculating...';
  }

  if (seconds < 5) return 'Less than 5 sec';

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.ceil(seconds % 60);

  if (minutes === 0) return `${remainingSeconds} sec`;

  if (remainingSeconds === 0) return `${minutes} min`;

  return `${minutes} min ${remainingSeconds} sec`;
}

export default function App() {
  const [screen, setScreen] = useState('home');
  const [selectedCollection, setSelectedCollection] = useState(null);
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [search, setSearch] = useState('');
  const [content, setContent] = useState([]);
  const [contentSearch, setContentSearch] = useState('');
  const [contentType, setContentType] = useState('all');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [sortNewestFirst, setSortNewestFirst] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [globalSyncing, setGlobalSyncing] = useState(false);
  const [globalProgress, setGlobalProgress] = useState(0);
  const [globalStatus, setGlobalStatus] = useState('idle');
  const [globalMessage, setGlobalMessage] = useState('');
  const [globalEta, setGlobalEta] = useState(null);
  const [globalCurrentTopic, setGlobalCurrentTopic] = useState('');
  const [resumeAvailable, setResumeAvailable] = useState(false);

  const lastRefreshRef = useRef(0);
  const syncingRef = useRef(false);
  const globalSyncingRef = useRef(false);
  const selectedTopicRef = useRef(null);

  const currentTopics = selectedCollection
    ? topicCollections[selectedCollection.name] || []
    : [];

  const filteredTopics = currentTopics.filter(topic =>
    topic.name.toLowerCase().includes(search.toLowerCase())
  );

  const allTopics = collections.flatMap(collection =>
    (topicCollections[collection.name] || []).map(topic => ({
      collection,
      topic,
    }))
  );

  // Restore saved update time and any unfinished global sync.
  useEffect(() => {
    const restoreState = async () => {
      try {
        const [lastUpdate, checkpointRaw] = await Promise.all([
          AsyncStorage.getItem(LAST_UPDATE_KEY),
          AsyncStorage.getItem(GLOBAL_CHECKPOINT_KEY),
        ]);

        if (lastUpdate) {
          setLastUpdated(Number(lastUpdate));
          lastRefreshRef.current = Number(lastUpdate);
        }

        if (checkpointRaw) {
          const checkpoint = JSON.parse(checkpointRaw);

          if (
            checkpoint &&
            Array.isArray(checkpoint.completedKeys) &&
            checkpoint.completedKeys.length < allTopics.length
          ) {
            setResumeAvailable(true);
            setGlobalProgress(checkpoint.completedKeys.length);
            setGlobalStatus('partial');

            if (checkpoint.failedTopicName) {
              setGlobalMessage(
                `Update paused at ${checkpoint.failedTopicName}. ` +
                `${checkpoint.completedKeys.length} topics were saved.`
              );
            } else {
              setGlobalMessage(
                `${checkpoint.completedKeys.length} topics saved. ` +
                'You can resume the update.'
              );
            }
          }
        }
      } catch (e) {
        // Ignore invalid or unavailable saved state.
      }
    };

    restoreState();
  }, []);

  // Update one selected topic.
  const syncTopic = async (topic, showLoader = false) => {
    if (!topic || syncingRef.current || globalSyncingRef.current) return;

    syncingRef.current = true;
    setError('');

    if (showLoader) setRefreshing(true);

    try {
      const freshContent = await fetchTopicContent(topic);
      const cleanContent = deduplicateContent(freshContent);
      const now = Date.now();

      await AsyncStorage.setItem(
        cacheKey(selectedCollection, topic),
        JSON.stringify(cleanContent)
      );

      await AsyncStorage.setItem(LAST_UPDATE_KEY, String(now));

      if (selectedTopicRef.current?.name === topic.name) {
        setContent(cleanContent);
      }

      setLastUpdated(now);
      lastRefreshRef.current = now;
      setError('');
    } catch (e) {
      setError(
        'Could not update from Aeon. Showing saved content if available. ' +
        (e.message || '')
      );
    } finally {
      syncingRef.current = false;
      setRefreshing(false);
      setLoading(false);
    }
  };

  // Update all topics, saving a checkpoint after every successful topic.
  const syncAllTopics = async () => {
    if (globalSyncingRef.current || syncingRef.current) return;

    globalSyncingRef.current = true;
    setGlobalSyncing(true);
    setGlobalStatus('updating');
    setGlobalMessage('Preparing catalogue synchronisation...');
    setGlobalCurrentTopic('');
    setGlobalEta(null);

    const total = allTopics.length;
    let checkpoint = null;

    try {
      const savedCheckpoint = await AsyncStorage.getItem(
        GLOBAL_CHECKPOINT_KEY
      );

      if (savedCheckpoint) {
        try {
          checkpoint = JSON.parse(savedCheckpoint);
        } catch (e) {
          checkpoint = null;
        }
      }

      // Start a fresh update only if no valid checkpoint exists.
      if (
        !checkpoint ||
        !Array.isArray(checkpoint.completedKeys) ||
        checkpoint.total !== total
      ) {
        checkpoint = {
          total,
          completedKeys: [],
          averageTopicMs: 0,
          durationSamples: 0,
          failedTopicName: null,
        };
      }

      const completedKeys = new Set(checkpoint.completedKeys);

      setGlobalProgress(completedKeys.size);
      setResumeAvailable(completedKeys.size > 0);

      let averageTopicMs = Number(checkpoint.averageTopicMs) || 0;
      let durationSamples = Number(checkpoint.durationSamples) || 0;

      for (let i = 0; i < total; i++) {
        const {collection, topic} = allTopics[i];
        const key = getTopicKey(collection, topic);

        // Never download a topic that was already saved successfully.
        if (completedKeys.has(key)) continue;

        setGlobalCurrentTopic(`${collection.name}: ${topic.name}`);
        setGlobalMessage(`Updating ${collection.name}: ${topic.name}`);

        const startTime = Date.now();

        try {
          const freshContent = await fetchTopicContent(topic);
          const cleanContent = deduplicateContent(freshContent);

          await AsyncStorage.setItem(
            cacheKey(collection, topic),
            JSON.stringify(cleanContent)
          );

          const duration = Date.now() - startTime;

          durationSamples += 1;
          averageTopicMs =
            averageTopicMs === 0
              ? duration
              : averageTopicMs +
                (duration - averageTopicMs) / durationSamples;

          completedKeys.add(key);

          checkpoint = {
            total,
            completedKeys: Array.from(completedKeys),
            averageTopicMs,
            durationSamples,
            failedTopicName: null,
          };

          // Persist immediately after every successful topic.
          await AsyncStorage.setItem(
            GLOBAL_CHECKPOINT_KEY,
            JSON.stringify(checkpoint)
          );

          setGlobalProgress(completedKeys.size);

          const remaining = total - completedKeys.size;

          setGlobalEta(
            remaining > 0
              ? Math.ceil((averageTopicMs * remaining) / 1000)
              : 0
          );
        } catch (e) {
          // Preserve completed topics and retry this exact topic next time.
          checkpoint = {
            total,
            completedKeys: Array.from(completedKeys),
            averageTopicMs,
            durationSamples,
            failedTopicName: topic.name,
            failedTopicKey: key,
          };

          await AsyncStorage.setItem(
            GLOBAL_CHECKPOINT_KEY,
            JSON.stringify(checkpoint)
          );

          setGlobalProgress(completedKeys.size);
          setGlobalEta(
            averageTopicMs > 0
              ? Math.ceil(
                  (averageTopicMs * (total - completedKeys.size)) / 1000
                )
              : null
          );

          setGlobalStatus('partial');
          setResumeAvailable(true);
          setGlobalMessage(
            `Update stopped at ${topic.name}. ` +
            `${completedKeys.size} of ${total} topics completed. ` +
            'Tap Update All to resume from this topic.'
          );

          return;
        }
      }

      // All topics have now completed successfully.
      const now = Date.now();

      await AsyncStorage.setItem(LAST_GLOBAL_UPDATE_KEY, String(now));
      await AsyncStorage.setItem(LAST_UPDATE_KEY, String(now));
      await AsyncStorage.removeItem(GLOBAL_CHECKPOINT_KEY);

      setLastUpdated(now);
      lastRefreshRef.current = now;
      setGlobalProgress(total);
      setGlobalEta(0);
      setGlobalStatus('success');
      setResumeAvailable(false);
      setGlobalCurrentTopic('');
      setGlobalMessage(`Successfully updated all ${total} topics.`);
    } catch (e) {
      setGlobalStatus('failed');
      setResumeAvailable(true);
      setGlobalMessage(
        'Could not save update progress. Please try again.'
      );
    } finally {
      globalSyncingRef.current = false;
      setGlobalSyncing(false);
      setGlobalCurrentTopic('');
    }
  };

  const openTopic = async topic => {
    setSelectedTopic(topic);
    selectedTopicRef.current = topic;
    setContent([]);
    setContentSearch('');
    setContentType('all');
    setError('');
    setSortNewestFirst(true);
    setScreen('topic');
    setLoading(true);

    try {
      const cached = await AsyncStorage.getItem(
        cacheKey(selectedCollection, topic)
      );

      if (cached && selectedTopicRef.current?.name === topic.name) {
        setContent(deduplicateContent(JSON.parse(cached)));
      }
    } catch (e) {
      // Continue with online request.
    }

    if (selectedTopicRef.current?.name === topic.name) {
      await syncTopic(topic);
    }
  };

  // Periodic refresh while a topic is open.
  useEffect(() => {
    if (screen !== 'topic' || !selectedTopic) return;

    const interval = setInterval(() => {
      if (Date.now() - lastRefreshRef.current >= REFRESH_INTERVAL) {
        syncTopic(selectedTopic, true);
      }
    }, 60 * 1000);

    return () => clearInterval(interval);
  }, [screen, selectedTopic, selectedCollection]);

  // Refresh when app returns to foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      if (
        nextState === 'active' &&
        screen === 'topic' &&
        selectedTopic &&
        Date.now() - lastRefreshRef.current >= REFRESH_INTERVAL
      ) {
        syncTopic(selectedTopic, true);
      }
    });

    return () => subscription.remove();
  }, [screen, selectedTopic, selectedCollection]);

  const openCollection = item => {
    setSelectedCollection(item);
    setSearch('');
    setSelectedTopic(null);
    selectedTopicRef.current = null;
    setContent([]);
    setContentSearch('');
    setError('');
    setScreen('topics');
  };

  const backToCollections = () => {
    setScreen('collections');
    setSelectedCollection(null);
    setSelectedTopic(null);
    selectedTopicRef.current = null;
    setSearch('');
    setContentSearch('');
    setContent([]);
    setError('');
  };

  const openEssayOrVideo = async item => {
    try {
      const url = item.type === 'video'
        ? 'https://aeon.co/videos/' + item.slug
        : 'https://aeon.co/essays/' + item.slug;

      await Linking.openURL(url);
    } catch (e) {
      setError('Unable to open this Aeon item.');
    }
  };

  const openAeonTopic = async () => {
    try {
      await Linking.openURL(
        getTopicUrl(selectedCollection, selectedTopic)
      );
    } catch (e) {
      setError('Unable to open the Aeon topic page.');
    }
  };

  const essayCount = content.filter(item => item.type === 'essay').length;
  const videoCount = content.filter(item => item.type === 'video').length;
  const totalCount = essayCount + videoCount;

  const displayedContent = content
    .filter(item => {
      const matchesSearch = (item.title || '')
        .toLowerCase()
        .includes(contentSearch.toLowerCase());

      const matchesType =
        contentType === 'all' || item.type === contentType;

      return matchesSearch && matchesType;
    })
    .slice()
    .sort((a, b) => {
      const dateA = new Date(a.publishedAt || 0).getTime();
      const dateB = new Date(b.publishedAt || 0).getTime();

      return sortNewestFirst ? dateB - dateA : dateA - dateB;
    });

  const progressPercent = allTopics.length
    ? (globalProgress / allTopics.length) * 100
    : 0;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F3F8FC" />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.logo}>AEON</Text>
            <Text style={styles.tagline}>DISCOVERY</Text>
          </View>
          <Text style={styles.headerMark}>✳</Text>
        </View>

        {/* HOME */}
        {screen === 'home' && (
          <>
            <View style={styles.intro}>
              <Text style={styles.smallHeading}>EXPLORE IDEAS</Text>
              <Text style={styles.heading}>Ideas worth{"\n"}your time.</Text>
              <Text style={styles.description}>
                Discover thoughtful essays and films exploring humanity, science and culture.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.libraryCard}
              onPress={() => setScreen('collections')}
              activeOpacity={0.8}
            >
              <Text style={styles.cardNumber}>01 / DISCOVER</Text>
              <Text style={styles.cardTitle}>Explore the Library</Text>
              <Text style={styles.cardDescription}>
                Discover essays and videos across five collections and 114 topics.
              </Text>
              <Text style={styles.arrow}>→</Text>
            </TouchableOpacity>
          </>
        )}

        {/* COLLECTIONS */}
        {screen === 'collections' && (
          <>
            <TouchableOpacity onPress={() => setScreen('home')}>
              <Text style={styles.back}>← BACK TO HOME</Text>
            </TouchableOpacity>

            <View style={styles.intro}>
              <Text style={styles.smallHeading}>THE AEON LIBRARY</Text>
              <Text style={styles.heading}>Essay collections.</Text>
              <Text style={styles.description}>
                Five collections. 114 topics. A world of ideas to explore.
              </Text>
            </View>

            <View style={styles.collectionGrid}>
              {collections.map(item => (
                <TouchableOpacity
                  key={item.name}
                  style={[
                    styles.collectionCard,
                    {backgroundColor: item.color},
                  ]}
                  onPress={() => openCollection(item)}
                >
                  <Text style={styles.cardNumber}>
                    {item.number} / COLLECTION
                  </Text>
                  <Text style={styles.collectionTitle}>{item.name}</Text>
                  <Text style={styles.topicCount}>{item.topics} TOPICS</Text>
                  <Text style={styles.collectionArrow}>↗</Text>
                </TouchableOpacity>
              ))}

              {/* UPDATE ALL */}
              <TouchableOpacity
                style={[styles.collectionCard, styles.updateAllCard]}
                onPress={syncAllTopics}
                disabled={globalSyncing}
                activeOpacity={0.8}
              >
                <Text style={styles.cardNumber}>06 / CATALOGUE SYNC</Text>

                {globalSyncing ? (
                  <>
                    <Text style={styles.collectionTitle}>Updating...</Text>

                    <Text style={styles.topicCount}>
                      {globalProgress} / {allTopics.length} COMPLETED
                    </Text>

                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {width: `${progressPercent}%`},
                        ]}
                      />
                    </View>

                    <Text style={styles.etaText}>
                      {globalEta === null
                        ? 'Calculating remaining time...'
                        : `${formatDuration(globalEta)} remaining`}
                    </Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.collectionTitle}>
                      {resumeAvailable ? 'Resume update' : 'Update all'}
                    </Text>

                    <Text style={styles.topicCount}>
                      {resumeAvailable
                        ? `${globalProgress} / ${allTopics.length} COMPLETED`
                        : '114 TOPICS'}
                    </Text>

                    <Text style={styles.collectionArrow}>↻</Text>

                    {resumeAvailable && (
                      <Text style={styles.globalCardFailure}>
                        RESUME SAVED UPDATE
                      </Text>
                    )}
                  </>
                )}

                {!globalSyncing && globalStatus === 'success' && (
                  <Text style={styles.globalCardStatus}>✓ UPDATED</Text>
                )}

                {!globalSyncing && globalStatus === 'partial' && (
                  <Text style={styles.globalCardFailure}>! UPDATE PAUSED</Text>
                )}

                {!globalSyncing && globalStatus === 'failed' && (
                  <Text style={styles.globalCardFailure}>✕ SAVE ERROR</Text>
                )}
              </TouchableOpacity>
            </View>

            {globalSyncing && (
              <View style={styles.globalMessagePanel}>
                <ActivityIndicator color="#193B56" size="small" />
                <View style={{flex: 1}}>
                  <Text style={styles.globalMessageText}>
                    {globalMessage}
                  </Text>
                  {!!globalCurrentTopic && (
                    <Text style={styles.globalCurrentTopic}>
                      CURRENT: {globalCurrentTopic}
                    </Text>
                  )}
                  <Text style={styles.globalEta}>
                    {globalEta === null
                      ? 'Estimating time remaining...'
                      : `Estimated time remaining: ${formatDuration(globalEta)}`}
                  </Text>
                </View>
              </View>
            )}

            {!globalSyncing && globalMessage !== '' && (
              <View style={styles.globalMessagePanel}>
                <Text
                  style={[
                    styles.globalMessageText,
                    globalStatus === 'success' && {color: '#287A52'},
                    (globalStatus === 'partial' || globalStatus === 'failed') &&
                      {color: '#B33A3A'},
                  ]}
                >
                  {globalStatus === 'success' ? '✓ ' : '⚠ '}
                  {globalMessage}
                </Text>
              </View>
            )}

            {!globalSyncing && resumeAvailable && (
              <Text style={styles.resumeNote}>
                Your completed topics are saved. Tap the Update All card to
                continue from the failed or unfinished topic.
              </Text>
            )}
          </>
        )}

        {/* TOPICS */}
        {screen === 'topics' && selectedCollection && (
          <>
            <TouchableOpacity onPress={backToCollections}>
              <Text style={styles.back}>← ALL COLLECTIONS</Text>
            </TouchableOpacity>

            <View style={styles.intro}>
              <Text style={styles.smallHeading}>
                COLLECTION {selectedCollection.number}
              </Text>
              <Text style={styles.heading}>{selectedCollection.name}.</Text>
              <Text style={styles.description}>
                {selectedCollection.description}
              </Text>
            </View>

            <Text style={styles.sectionHeading}>Explore topics</Text>

            <TextInput
              style={styles.searchInput}
              placeholder={`Search ${selectedCollection.name} topics...`}
              placeholderTextColor="#8799A8"
              value={search}
              onChangeText={setSearch}
            />

            <Text style={styles.resultCount}>
              {filteredTopics.length} TOPICS
            </Text>

            <View style={styles.topicGrid}>
              {filteredTopics.map(topic => (
                <TouchableOpacity
                  key={topic.name}
                  style={[
                    styles.topicCard,
                    {backgroundColor: selectedCollection.color},
                  ]}
                  onPress={() => openTopic(topic)}
                  activeOpacity={0.75}
                >
                  <Text style={styles.topicCardNumber}>
                    {String(currentTopics.indexOf(topic) + 1).padStart(2, '0')}
                  </Text>

                  <Text style={styles.topicCardName}>
                    {topic.name}
                  </Text>

                  <Text style={styles.topicCardArrow}>↗</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        {/* TOPIC CATALOGUE */}
        {screen === 'topic' && selectedTopic && (
          <>
            <TouchableOpacity onPress={() => setScreen('topics')}>
              <Text style={styles.back}>
                ← {selectedCollection.name.toUpperCase()} TOPICS
              </Text>
            </TouchableOpacity>

            <View style={styles.intro}>
              <Text style={styles.smallHeading}>
                {selectedCollection.name.toUpperCase()} / TOPIC
              </Text>
              <Text style={styles.heading}>{selectedTopic.name}.</Text>
              <Text style={styles.description}>
                Explore essays and videos filed under this topic.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.aeonTopicButton}
              onPress={openAeonTopic}
              activeOpacity={0.75}
            >
              <Text style={styles.aeonTopicButtonText}>
                OPEN TOPIC ON AEON ↗
              </Text>
            </TouchableOpacity>

            {/* LAST UPDATE */}
            <View style={styles.updatePanel}>
              <View style={{flex: 1}}>
                <Text style={styles.updateLabel}>LAST SUCCESSFUL UPDATE</Text>
                <Text style={styles.updateTime}>
                  {formatUpdateTime(lastUpdated)}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.refreshButton}
                onPress={() => syncTopic(selectedTopic, true)}
                disabled={refreshing || globalSyncing}
              >
                {refreshing
                  ? <ActivityIndicator color="#FFFFFF" size="small" />
                  : <Text style={styles.refreshButtonText}>↻ UPDATE</Text>
                }
              </TouchableOpacity>
            </View>

            {loading && content.length === 0 && (
              <View style={styles.loading}>
                <ActivityIndicator size="large" color="#193B56" />
                <Text style={styles.note}>Loading catalogue...</Text>
              </View>
            )}

            {!!error && <Text style={styles.error}>{error}</Text>}

            {!loading && content.length === 0 && !error && (
              <Text style={styles.note}>
                No catalogue items found for this topic.
              </Text>
            )}

            {content.length > 0 && (
              <>
                <TextInput
                  placeholder="Search essays and videos..."
                  placeholderTextColor="#8799A8"
                  value={contentSearch}
                  onChangeText={setContentSearch}
                  style={styles.searchInput}
                />

                <View style={styles.filterRow}>
                  {[
                    {label: `ALL (${totalCount})`, value: 'all'},
                    {label: `ESSAYS (${essayCount})`, value: 'essay'},
                    {label: `VIDEOS (${videoCount})`, value: 'video'},
                  ].map(option => (
                    <TouchableOpacity
                      key={option.value}
                      onPress={() => setContentType(option.value)}
                      style={[
                        styles.filterButton,
                        contentType === option.value && styles.filterActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterText,
                          contentType === option.value && styles.filterTextActive,
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.sortRow}>
                  <Text style={styles.resultCount}>
                    {displayedContent.length} ITEMS
                  </Text>

                  <TouchableOpacity
                    style={styles.sortButton}
                    onPress={() => setSortNewestFirst(!sortNewestFirst)}
                  >
                    <Text style={styles.sortButtonText}>
                      {sortNewestFirst ? 'NEWEST ↓' : 'OLDEST ↑'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.articleGrid}>
                  {displayedContent.map((item, index) => (
                    <TouchableOpacity
                      key={item.id || item.slug}
                      style={styles.articleCard}
                      onPress={() => openEssayOrVideo(item)}
                    >
                      <View style={styles.articleCardTop}>
                        <Text style={styles.articleIndex}>
                          {String(index + 1).padStart(2, '0')}
                        </Text>
                        <Text style={styles.articleOpen}>↗</Text>
                      </View>

                      <Text style={styles.itemType}>
                        {item.type === 'video' ? 'VIDEO' : 'ESSAY'}
                      </Text>

                      <Text style={styles.articleTitle}>
                        {item.title}
                      </Text>

                      <Text style={styles.articleDate}>
                        {formatDate(item.publishedAt)}
                      </Text>

                      <Text style={styles.articleRead}>
                        {item.type === 'video' ? 'WATCH ON AEON' : 'READ ON AEON'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
          </>
        )}

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            AN INDEPENDENT DISCOVERY COMPANION
          </Text>
          <Text style={styles.footerText}>Not affiliated with Aeon.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F3F8FC'},
  content: {paddingHorizontal: 24, paddingTop: 25, paddingBottom: 40},

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 45,
  },
  logo: {fontSize: 27, fontWeight: '800', letterSpacing: 5, color: '#193B56'},
  tagline: {fontSize: 10, letterSpacing: 4, color: '#7290A6', marginTop: 4},
  headerMark: {fontSize: 25, color: '#7290A6'},

  intro: {marginBottom: 30},
  smallHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 3,
    color: '#6489A5',
    marginBottom: 14,
  },
  heading: {
    fontSize: 39,
    lineHeight: 48,
    fontWeight: '700',
    color: '#193B56',
  },
  description: {
    fontSize: 15,
    lineHeight: 24,
    color: '#62788A',
    marginTop: 14,
  },

  libraryCard: {
    backgroundColor: '#DCECF8',
    borderRadius: 22,
    padding: 25,
    minHeight: 220,
    marginBottom: 18,
  },
  cardNumber: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
    color: '#66839A',
  },
  cardTitle: {
    fontSize: 30,
    fontWeight: '700',
    color: '#193B56',
    marginTop: 25,
  },
  cardDescription: {
    fontSize: 14,
    lineHeight: 22,
    color: '#526D81',
    marginTop: 10,
  },
  arrow: {
    fontSize: 27,
    color: '#193B56',
    textAlign: 'right',
    marginTop: 10,
  },

  back: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
    color: '#6489A5',
    marginBottom: 28,
  },

  collectionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  collectionCard: {
    width: '48%',
    minHeight: 175,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  collectionTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: '#193B56',
    marginTop: 23,
  },
  topicCount: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#66839A',
    marginTop: 10,
  },
  collectionArrow: {
    fontSize: 21,
    color: '#193B56',
    textAlign: 'right',
    marginTop: 8,
  },

  updateAllCard: {
    backgroundColor: '#DCECF8',
    borderWidth: 1,
    borderColor: '#C7DFEF',
  },
  progressTrack: {
    height: 5,
    backgroundColor: '#FFFFFF',
    borderRadius: 5,
    marginTop: 15,
    overflow: 'hidden',
  },
  progressFill: {
    height: 5,
    backgroundColor: '#193B56',
    borderRadius: 5,
  },
  etaText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#193B56',
    marginTop: 10,
  },
  globalCardStatus: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#287A52',
    marginTop: 12,
  },
  globalCardFailure: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#B33A3A',
    marginTop: 12,
  },
  globalMessagePanel: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE7EF',
    padding: 14,
    marginTop: 8,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  globalMessageText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 19,
    color: '#526D81',
  },
  globalCurrentTopic: {
    fontSize: 10,
    lineHeight: 16,
    color: '#6489A5',
    marginTop: 6,
  },
  globalEta: {
    fontSize: 11,
    fontWeight: '700',
    color: '#193B56',
    marginTop: 7,
  },
  resumeNote: {
    fontSize: 11,
    lineHeight: 18,
    color: '#8297A8',
    marginTop: 2,
    marginBottom: 10,
  },

  sectionHeading: {
    fontSize: 23,
    fontWeight: '700',
    color: '#193B56',
    marginBottom: 16,
  },
  topicGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  topicCard: {
    width: '48%',
    minHeight: 125,
    borderRadius: 18,
    padding: 15,
    marginBottom: 14,
    justifyContent: 'space-between',
  },
  topicCardNumber: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
    color: '#66839A',
  },
  topicCardName: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: '#193B56',
    marginTop: 12,
  },
  topicCardArrow: {
    fontSize: 19,
    color: '#193B56',
    textAlign: 'right',
    marginTop: 8,
  },

  searchInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE5EC',
    borderRadius: 13,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 14,
    color: '#193B56',
    marginBottom: 18,
  },
  resultCount: {
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: '700',
    color: '#8297A8',
  },

  aeonTopicButton: {
    backgroundColor: '#193B56',
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginTop: -12,
    marginBottom: 20,
    alignItems: 'center',
  },
  aeonTopicButtonText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: '#FFFFFF',
  },

  updatePanel: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE7EF',
    borderRadius: 13,
    padding: 14,
    marginBottom: 22,
    flexDirection: 'row',
    alignItems: 'center',
  },
  updateLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#8297A8',
  },
  updateTime: {
    fontSize: 12,
    color: '#193B56',
    marginTop: 6,
  },
  refreshButton: {
    backgroundColor: '#193B56',
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 9,
    marginLeft: 10,
    minWidth: 88,
    alignItems: 'center',
  },
  refreshButtonText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 1,
  },

  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  filterButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 7,
    backgroundColor: '#E5EDF3',
    borderRadius: 9,
    alignItems: 'center',
  },
  filterActive: {backgroundColor: '#193B56'},
  filterText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#526D81',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  filterTextActive: {color: '#FFFFFF'},

  sortRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sortButton: {
    backgroundColor: '#DCECF8',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  sortButtonText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#193B56',
  },

  articleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  articleCard: {
    width: '48%',
    minHeight: 190,
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#DCE7EF',
    padding: 13,
    marginBottom: 13,
    justifyContent: 'space-between',
  },
  articleCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  articleIndex: {
    fontSize: 11,
    fontWeight: '700',
    color: '#7290A6',
    letterSpacing: 1,
  },
  articleOpen: {fontSize: 17, color: '#193B56'},
  itemType: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#6489A5',
    marginBottom: 8,
  },
  articleTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    color: '#193B56',
    flex: 1,
  },
  articleDate: {
    fontSize: 10,
    color: '#8297A8',
    marginTop: 13,
  },
  articleRead: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#6489A5',
    marginTop: 10,
  },

  loading: {alignItems: 'center', padding: 25},
  note: {fontSize: 14, lineHeight: 22, color: '#62788A', marginTop: 22},
  error: {color: '#B33A3A', fontSize: 12, lineHeight: 19, marginVertical: 12},

  footer: {alignItems: 'center', marginTop: 35, gap: 8},
  footerText: {
    fontSize: 9,
    letterSpacing: 2,
    color: '#8297A8',
    textAlign: 'center',
  },
});

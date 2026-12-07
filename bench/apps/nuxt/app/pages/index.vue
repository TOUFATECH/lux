<script setup lang="ts">
useHead({ title: "Accueil" });
const route = useRoute();
const { data: articles } = await useAsyncData("articles", async () => [
  { slug: "bonjour", titre: "Bonjour LUX" },
  { slug: "signaux", titre: "Comprendre les signaux" },
]);
</script>
<template>
  <h1>Bienvenue{{ route.query.nom ? `, ${route.query.nom}` : "" }} !</h1>
  <p>Cette page est rendue côté serveur.</p>
  <section class="carte"><h2>Compteur</h2><Counter :start="3" /></section>
  <section class="carte"><h2>Articles</h2>
    <ul><li v-for="a in articles" :key="a.slug"><a :href="`/blog/${a.slug}`">{{ a.titre }}</a></li></ul>
  </section>
</template>

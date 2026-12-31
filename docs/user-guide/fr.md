# Guide d'utilisation de Crucible

[النسخة العربية](ar.md)

Ce guide couvre ce qui fonctionne aujourd'hui : le **contrôle d'un lot** et la **déclaration d'un défaut**, le **rapport de non-conformité (RNC)**, le blocage et la libération du lot. Les captures montrent des données de démonstration. Les textes écrits par les utilisateurs, comme le titre d'un défaut, restent dans la langue de leur auteur.

**Trouvez votre rôle**

| Vous êtes | Lisez |
|---|---|
| Contrôleur qualité | 1, 2, 3, 6 et 7 |
| Chef de production | 1, 2 (sans la signature), 3, 6 et 7 |
| Responsable qualité | Toutes les parties |
| Auditeur | 1 et 7 |
| Administrateur, responsable d'action | 1 et 7 |

**Quelques mots**

| Mot | Sens |
|---|---|
| Contrôle | Certaines définitions du tableau de bord disent encore « inspection ». C'est la même chose. |
| OF | Ordre de fabrication. |
| NQA (ou AQL) | Niveau de qualité acceptable choisi dans le plan. |
| Ac, Re | Ac : nombre maximal d'unités non conformes pour accepter le lot. Re : nombre à partir duquel il est rejeté. |
| LSL, USL | Limite inférieure et limite supérieure de la caractéristique. |
| RNC | Rapport de non-conformité. Sa référence commence par `NCR`. |

## 1. Se connecter et se repérer

### Connexion

1. Ouvrez l'adresse de Crucible donnée par votre administrateur.
2. Saisissez votre matricule (par exemple `QI-0417`) et votre mot de passe.
3. À la première connexion, choisissez un nouveau mot de passe si on vous le demande.

Après 5 mots de passe incorrects, le compte est verrouillé 15 minutes. Un administrateur peut le déverrouiller plus tôt. Ces deux valeurs peuvent être changées par votre usine.

Le contrôleur et le responsable qualité ont aussi besoin d'un **PIN** pour signer. L'administrateur le met en place. Ne le communiquez à personne : il vaut votre signature.

**Choisir la langue.** Ouvrez le menu de votre compte (vos initiales, en haut de l'écran), puis choisissez la langue sur la ligne **Langue**. Le choix est gardé dans ce navigateur : refaites-le sur un autre appareil. Sur un poste partagé, vérifiez la langue en arrivant. La page de connexion reprend la dernière langue utilisée dans Crucible sur ce navigateur.

**Gardez la connexion.** Les résultats, les défauts et la signature ne sont enregistrés qu'avec le réseau. Si Crucible indique « Hors ligne », attendez le retour du réseau, puis vérifiez votre dernière saisie.

### Se déplacer dans Crucible

| Élément | À quoi il sert |
|---|---|
| Logo Crucible, en haut | Ouvre le menu complet. Les parties non disponibles portent la mention « Version ultérieure ». |
| Recherche, en haut | Saisissez le code complet d'un lot, d'un ordre de fabrication (OF), d'un contrôle, d'un défaut ou d'un RNC, puis Entrée pour l'ouvrir. Tout autre mot est cherché dans les défauts. Sur téléphone, cette recherche du haut n'apparaît pas : utilisez le champ de recherche des pages **Contrôles** et **Défauts / RNC**, ou le code du lot dans **Traçabilité des lots**. |
| **En ligne** ou **Hors ligne** | Indique l'état du réseau. |
| Bandeau rouge | Apparaît quand des lots sont bloqués, et y conduit. |
| Vos initiales | Menu de votre compte : langue, thème, **Changer d'utilisateur** et **Se déconnecter**. |

**Sur un poste partagé**, ouvrez le menu de votre compte et appuyez sur **Changer d'utilisateur**. Votre session se termine. La personne suivante se connecte avec son propre matricule et son mot de passe, et revient sur la même page. Terminez vos saisies avant.

Sur un écran large, les pages principales sont en haut. Sur téléphone, elles sont dans une barre en bas.

![Menu complet](images/11-menu.png)

### Tableau de bord

Le **Tableau de bord** montre ce qui demande votre attention : lots bloqués et défauts critiques. Il montre aussi des indicateurs comme le **Taux de défauts** et le **Rendement premier passage**.

1. Choisissez le site, la ligne, le produit, l'équipe et la période.
2. Appuyez sur un indicateur pour voir les enregistrements utilisés.

Un tiret « — » pour les RNC et les actions correctives veut dire que le nombre n'est pas calculé, pas qu'il est zéro. Les RNC se trouvent dans **Défauts / RNC**, puis **RNC** dans le menu. Les définitions des indicateurs ne sont pas encore validées ; la page de chaque indicateur le rappelle.

![Tableau de bord](images/10-tableau-de-bord.png)

## 2. Contrôler un lot

*Contrôleur qualité, chef de production, responsable qualité.*

### Démarrer

1. Ouvrez **Contrôles**. Le planning montre les tâches à faire. Pour trouver une tâche, cherchez son numéro, le lot ou l'OF, ou appuyez sur **Mes tâches**.
2. Appuyez sur **Démarrer** sur la ligne du lot. Pour un contrôle déjà commencé, appuyez sur **Reprendre**.
3. Vérifiez la ligne, l'OF, le lot et l'étape, puis choisissez l'équipe et le poste.
4. Appuyez sur **Continuer vers l'échantillonnage**.

Pour un lot absent du planning, utilisez **Contrôle non planifié**.

![Planning des contrôles](images/01-planning.png)

| Statut de la tâche | Sens |
|---|---|
| À faire | Pas commencée, attribuée à personne. |
| Attribuée | Pas commencée, attribuée à un contrôleur. |
| En cours | Le contrôle a commencé. Appuyez sur **Reprendre**. |
| En retard | L'échéance est passée et le contrôle n'a pas commencé. |
| Terminée | Le contrôle est signé. Appuyez sur **Voir** pour le consulter. |

Si le lot ne peut pas être contrôlé, l'écran dit pourquoi :

| Message | Que faire |
|---|---|
| Ce lot est bloqué. | Prévenez le responsable qualité. Lui seul peut le libérer. |
| Ce lot n'est pas encore complet. | Attendez la fin de la production du lot. |
| Un contrôle est déjà en cours pour ce lot. | Reprenez-le depuis le planning. |
| Ce lot a déjà été contrôlé à cette étape. | Consultez le contrôle existant. |
| Ce lot est clôturé. | Aucun contrôle n'est possible. |
| Aucun plan de contrôle approuvé pour ce produit et cette étape. | Prévenez le responsable qualité. |

### Lire l'échantillon

Le serveur calcule le nombre d'unités à contrôler, Ac et Re. Vous n'avez rien à calculer.

Sur l'image : un lot de 300 unités et un échantillon de 50. Le lot est accepté avec 1 unité non conforme au plus (Ac = 1) et rejeté à partir de 2 (Re = 2).

Prélevez les unités dans tout le lot, puis appuyez sur **Commencer l'unité 01**. L'identification des unités par numéro de série est facultative.

![Plan d'échantillonnage](images/02-echantillon.png)

> La table d'échantillonnage actuelle est **provisoire**. Elle sert aux essais et aux démonstrations, pas à une décision réelle de production.

### Saisir les résultats

1. Pour une mesure, saisissez la valeur puis **Enregistrer**. Pour un critère visuel, choisissez **Conforme** ou **Non conforme**.
2. Crucible passe à la caractéristique suivante, même après un résultat non conforme.
3. Continuez jusqu'à la dernière unité.

Une valeur égale à la limite est conforme. Une unité avec plusieurs caractéristiques non conformes compte une seule fois.

![Résultat non conforme](images/03-execution.png)

| Situation | Que faire |
|---|---|
| Résultat **non conforme** | Isolez et repérez la pièce. Revenez sur la caractéristique dans la liste de l'unité, puis appuyez sur **Déclarer un défaut** (partie 3). |
| Erreur de saisie | Appuyez sur **Corriger**, saisissez la nouvelle valeur et le motif. L'ancienne valeur reste dans l'historique. |
| Mesure impossible | Appuyez sur **Mesure impossible** et choisissez le motif. L'unité reste incomplète : mesurez-la avec **Mesurer maintenant** avant la signature. |
| Interruption | Quittez la page. Les résultats enregistrés sont conservés ; reprenez depuis le planning. |

### Vérifier et signer

1. Appuyez sur **Revoir les résultats**. Toutes les unités doivent être complètes.
2. Vérifiez les unités non conformes et déclarez les défauts manquants.
3. Lisez la proposition du serveur : **Accepter le lot** ou **Rejeter le lot**.
4. Appuyez sur **Signer avec PIN** et saisissez votre PIN.

![Revue des résultats](images/04-revue.png)

| Rôle | À la signature |
|---|---|
| Contrôleur qualité | Signe la proposition du serveur. En cas de désaccord, ne signez pas et appelez le responsable qualité. |
| Responsable qualité | Peut signer la décision contraire, avec un motif obligatoire. |
| Chef de production | Ne peut pas signer. Demandez au contrôleur ou au responsable qualité. |

![Saisie du PIN](images/05-pin.png)

Après 3 PIN incorrects, la signature est verrouillée 15 minutes. L'administrateur peut la déverrouiller plus tôt. Un contrôle signé ne peut plus être modifié.

**Ensuite**

- Lot **accepté** : il peut passer à l'étape suivante.
- Lot **rejeté** : il est **bloqué** aussitôt. Isolez-le physiquement et prévenez vous-même le responsable qualité : Crucible n'envoie pas encore de notification.

## 3. Déclarer un défaut

*Contrôleur qualité, chef de production, responsable qualité.*

Il y a deux points de départ :

- **depuis un résultat non conforme** : le contrôle, l'unité, le lot, le poste et l'équipe sont déjà remplis et ne peuvent pas être changés ;
- **hors contrôle** : ouvrez **Défauts / RNC**, puis **Déclarer un défaut**.

![Déclaration d'un défaut hors contrôle](images/06-declaration.png)

1. Hors contrôle, choisissez la ligne, le poste, l'équipe et l'heure. Ajoutez le code du lot si vous le connaissez : sans lui, le lot ne peut pas être bloqué.
2. Choisissez le **code défaut**. Le titre, et souvent la catégorie et la gravité, sont proposés.
3. Vérifiez la **gravité**. Ne gardez pas la valeur proposée sans la lire.
4. Indiquez la **quantité concernée** et, si possible, l'emplacement sur la pièce.
5. Ajoutez des photos : 5 au maximum, 10 Mo chacune, JPEG, PNG ou WebP. Attendez « Envoyée » avant de continuer. Évitez les visages.
6. Appuyez sur **Vérifier et soumettre**, relisez, puis **Soumettre la déclaration**.
7. Notez la référence, par exemple `DEF-2026-0001`.

| Gravité | Quand | Effet |
|---|---|---|
| Critique | Sécurité, fonction ou client touché | Le lot indiqué est **bloqué** dès la soumission |
| Majeur | Risque de défaillance ou d'usage dégradé | Pas de blocage automatique |
| Mineur | Aspect, ou dans la tolérance du client | Pas de blocage automatique |

**Attention.** Une déclaration soumise ne peut plus être corrigée par son auteur. En cas d'erreur, prévenez le responsable qualité. Des photos peuvent être ajoutées plus tard : ouvrez le défaut, puis **Preuves**, puis **Ajouter des photos**. Aucune photo envoyée ne peut être retirée.

| Message ou problème | Que faire |
|---|---|
| « Obligatoire » sous un champ | Remplissez ce champ. Le bas de la page indique combien il en reste. |
| Mauvaise équipe | Crucible ne vérifie pas que l'équipe correspond à l'heure. Relisez les deux, et appuyez sur **Changer d'équipe** dans la fenêtre de vérification si besoin. |
| La date est refusée | Elle ne peut pas être dans le futur. |
| Photo refusée | Vérifiez le format (JPEG, PNG, WebP) et la taille. |
| Perte de réseau à l'envoi | Vérifiez dans la boîte des défauts si la déclaration existe avant de recommencer. |

## 4. Trier les défauts

*Responsable qualité.*

1. Ouvrez **Défauts / RNC** et choisissez **À trier**. Commencez par les critiques.
2. Ouvrez le défaut. Lisez la description, les photos et le résultat du contrôle.
3. Choisissez :
   - **Classer** : c'est un vrai défaut. Choisissez la catégorie et la zone de procédé, confirmez ou changez la gravité, évaluez la récurrence ;
   - **Rejeter** : doublon, mauvaise pièce ou valeur dans la tolérance. Le motif est obligatoire.

![Tri d'un défaut](images/07-tri.png)

Si vous passez un défaut à « Critique », son lot est bloqué aussitôt. Un défaut classé peut être reclassé. Seul un défaut « Nouveau » peut être rejeté. Rejeter un défaut critique ne libère pas le lot : faites-le séparément.

## 5. Libérer un lot bloqué

*Responsable qualité.*

1. Ouvrez **Traçabilité des lots** et choisissez le lot, ou suivez le bandeau rouge.
2. Lisez la cause du blocage et les défauts liés.
3. Si des pièces ne sont pas conformes, ouvrez un RNC (partie 6) et faites sur le terrain ce qui est nécessaire : tri, reprise, isolement.
4. Appuyez sur **Libérer le lot**, écrivez le motif et cochez la confirmation du confinement. Si des RNC du lot ne sont pas clôturés, la fenêtre les cite : vérifiez d'abord leur décision. La libération ne les clôture pas.

![Lot bloqué](images/08-lot-bloque.png)

![Libération du lot](images/09-liberation.png)

Le bouton de libération est grisé pour les autres rôles. La libération est enregistrée avec votre nom et reste dans l'historique du lot. Un lot libéré après un rejet peut être contrôlé à nouveau.

## 6. Traiter une non-conformité (RNC)

*Contrôleur qualité, chef de production, responsable qualité.*

Un RNC décrit des pièces non conformes d'un lot, ce qui a été fait pour les confiner et la décision prise.

**Ouvrir un RNC**

1. Appuyez sur **Ouvrir un RNC** dans la page du lot, dans l'onglet **RNC** d'un défaut ou dans la liste des RNC.
2. Vérifiez le lot. Regardez s'il a déjà un RNC pour le même problème.
3. Cochez les défauts concernés. C'est facultatif.
4. Remplissez le titre, la description et la quantité concernée, puis appuyez sur **Ouvrir le RNC**.

Ouvrir un RNC ne bloque pas le lot.

**Le suivre**

| Statut | Étape suivante | Qui |
|---|---|---|
| Ouvert | **Ajouter un confinement** : écrivez ce qui a été fait pour arrêter les pièces. | Contrôleur, chef de production ou responsable qualité |
| Confiné | **Prendre la décision** : choisissez le traitement des pièces et justifiez-le. La décision ne peut plus être modifiée. | Responsable qualité |
| Décision prise | **Clôturer le RNC**, une fois la décision appliquée. | Responsable qualité |
| Clôturé | Aucune. Le RNC ne peut plus être modifié. | |

![RNC confiné, en attente de décision](images/13-rnc.png)

**Attention.** Clôturer un RNC ne libère pas le lot. Libérez-le depuis sa page (partie 5).

Crucible ne vérifie pas que la décision a été appliquée. Le nom d'une autre personne n'est pas affiché dans le RNC, seulement la date.

| Message | Que faire |
|---|---|
| « Aucun lot avec ce code » | Vérifiez le code. Le lot peut aussi appartenir à un autre site. |
| « Ce RNC a été modifié par une autre personne » | Relisez le RNC, puis enregistrez à nouveau. Votre texte est conservé. |
| Le RNC n'a pas été ouvert | Vérifiez le réseau et appuyez de nouveau sur le bouton. Le RNC ne sera pas créé en double. |

## 7. Consulter

### Trouver un défaut

1. Ouvrez **Défauts / RNC**.
2. Cherchez par référence, code, lot ou titre, ou utilisez les filtres : gravité, statut, catégorie, ligne, équipe et période.
3. Appuyez sur la ligne pour un aperçu, puis sur **Ouvrir la fiche du défaut**.

![Boîte des défauts](images/12-defauts.png)

| Statut du défaut | Sens |
|---|---|
| Nouveau | Déclaré, en attente de tri. |
| Classé | Confirmé par le responsable qualité, avec sa catégorie et sa gravité. |
| Rejeté | Écarté par le responsable qualité, avec un motif. |

La liste des statuts propose aussi « En cours », « Clôturé » et d'autres. Ils ne sont pas encore utilisés.

### Statut d'un lot

Ouvrez **Traçabilité des lots**. La page montre les lots bloqués. Pour un autre lot, saisissez son code puis appuyez sur **Ouvrir**. Pour voir les lots d'un ordre de fabrication, choisissez **OF** et saisissez son code complet.

| Statut du lot | Sens |
|---|---|
| En production | Sa production n'est pas terminée. |
| En attente de contrôle | Prêt à être contrôlé, ou en attente de l'étape suivante. |
| En contrôle | Contrôle commencé, pas encore signé. |
| Accepté | Accepté à toutes les étapes de contrôle prévues. |
| Bloqué | Ne le déplacez pas et ne l'utilisez pas. |
| Libéré | Libéré par le responsable qualité après un blocage. |
| Clôturé | Ne peut plus être contrôlé. |

Pour un lot bloqué, la **Fiche de blocage** donne l'origine, le motif, la quantité et l'heure. Après la libération, la page montre qui l'a faite, pourquoi et quand. Elle montre aussi les contrôles, les défauts et les RNC du lot.

### Revoir un contrôle

Dans le planning, appuyez sur **Voir**. Le plan, l'échantillon, la décision et la signature sont dans **Vue d'ensemble**, toutes les valeurs dans **Résultats**, et les opérations dans **Historique d'audit**.

### Droits

| Rôle | Accès aujourd'hui |
|---|---|
| Auditeur | Contrôles, défauts, RNC, lots et tableau de bord, sans rien modifier. Peut exporter les défauts en CSV. |
| Administrateur | Tableau de bord. Les comptes, les PIN et les paramètres se gèrent dans l'administration technique. |
| Responsable d'action | Tableau de bord seulement. Ses actions arriveront avec les CAPA. |

Le responsable qualité, le chef de production, l'auditeur et l'administrateur peuvent aussi exporter la liste des défauts dans **Rapports & analyses**, avec des filtres : période, gravité, statut, catégorie, ligne et équipe. Dans la boîte des défauts, **Exporter en CSV** garde vos filtres.

### Rapports

*Responsable qualité, chef de production, auditeur, administrateur.*

| Rapport | Comment |
|---|---|
| **Rapport de période** : défauts détectés et RNC ouverts entre deux dates, en Excel ou CSV | **Rapports & analyses** : choisissez les dates (366 jours au plus), le format et la langue, puis **Générer le rapport**. |
| **Rapport de contrôle du lot** : contrôles signés d'un lot, en PDF | **Rapports & analyses**, avec le code du lot, ou le bouton du rapport dans la page du lot ou du contrôle. |

Chaque rapport est enregistré dans le journal d'audit. Ces deux rapports existent seulement si votre serveur contient cette fonction. Sinon, la page le dit et aucun fichier n'est créé.

Si l'écran indique « Non disponible pour votre rôle », votre rôle ne permet pas d'ouvrir la page. En cas d'erreur, voyez l'administrateur.

## Pas encore disponible

Certaines de ces fonctions apparaissent à l'écran, grisées ou marquées « Version ultérieure ».

| Fonction | Aujourd'hui | Que faire |
|---|---|---|
| Listes de l'usine et import CSV, dans **Administration** | Ouverts au responsable qualité et à l'administrateur, seulement si votre serveur contient cette fonction. Sinon la page dit « Fonction prévue ». | Voyez l'administrateur. |
| CAPA et « Mes actions » | Pages non disponibles. | Suivez les actions avec la méthode actuelle de votre usine. |
| Notifications | Crucible n'envoie aucune notification. | Prévenez vous-même la personne concernée. |
| Rapport RNC et rapport 8D en PDF, Excel des autres listes | Marqués « Pas encore disponibles ». | Le rapport de période contient les RNC. |
| Travail hors ligne | Rien n'est enregistré sans réseau. | Attendez le retour du réseau, puis vérifiez la dernière valeur. |
| Plans de contrôle dans l'application | Page non disponible. Les plans sont préparés dans l'administration technique. | Voyez le responsable qualité. |
| Recherche d'un lot par numéro de série ou lot fournisseur | Choix grisés dans **Traçabilité des lots**. | Utilisez le code du lot ou celui de l'OF. |
| Langue enregistrée dans le compte | Gardée dans le navigateur seulement. | Choisissez la langue sur chaque appareil. |

Ce guide sera complété quand ces fonctions existeront.

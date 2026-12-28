# Guide d'utilisation de Crucible

[النسخة العربية](ar.md)

Ce guide couvre ce qui fonctionne aujourd'hui : le **contrôle d'un lot** et la **déclaration d'un défaut**, jusqu'au blocage et à la libération du lot. Les captures montrent des données de démonstration.

**Trouvez votre rôle**

| Vous êtes | Lisez |
|---|---|
| Contrôleur qualité | 1, 2, 3 |
| Chef de production | 1, 2 (sans la signature), 3 |
| Responsable qualité | 1 à 5 |
| Auditeur | 1 et 6 |
| Administrateur, responsable d'action | 1 et 6 |

**Quelques mots**

| Mot | Sens |
|---|---|
| Contrôle | Certaines définitions du tableau de bord disent encore « inspection ». C'est la même chose. |
| OF | Ordre de fabrication. |
| NQA (ou AQL) | Niveau de qualité acceptable choisi dans le plan. |
| Ac, Re | Ac : nombre maximal d'unités non conformes pour accepter le lot. Re : nombre à partir duquel il est rejeté. |
| LSL, USL | Limite inférieure et limite supérieure de la caractéristique. |
| RNC | Rapport de non-conformité. |

## 1. Se connecter

1. Ouvrez l'adresse de Crucible donnée par votre administrateur.
2. Saisissez votre matricule (par exemple `QI-0417`) et votre mot de passe.
3. À la première connexion, choisissez un nouveau mot de passe si on vous le demande.

Après 5 mots de passe incorrects, le compte est verrouillé 15 minutes. Un administrateur peut le déverrouiller plus tôt. Ces deux valeurs peuvent être changées par votre usine.

Le contrôleur et le responsable qualité ont aussi besoin d'un **PIN** pour signer. L'administrateur le met en place. Ne le communiquez à personne : il vaut votre signature.

**Choisir la langue.** Ouvrez le menu de votre compte (vos initiales, en haut de l'écran), puis choisissez la langue sur la ligne **Langue**. Le choix est gardé dans ce navigateur : refaites-le sur un autre appareil. Sur un poste partagé, vérifiez la langue en arrivant. La page de connexion reprend la dernière langue utilisée dans Crucible sur ce navigateur.

**Gardez la connexion.** Les résultats, les défauts et la signature ne sont enregistrés qu'avec le réseau. Si Crucible indique « Hors ligne », attendez le retour du réseau, puis vérifiez votre dernière saisie.

## 2. Contrôler un lot

*Contrôleur qualité, chef de production, responsable qualité.*

### Démarrer

1. Ouvrez **Contrôles**. Le planning montre les tâches à faire.
2. Appuyez sur **Démarrer** sur la ligne du lot. Pour un contrôle déjà commencé, appuyez sur **Reprendre**.
3. Vérifiez la ligne, l'OF, le lot et l'étape, puis choisissez l'équipe et le poste.
4. Appuyez sur **Continuer vers l'échantillonnage**.

Pour un lot absent du planning, utilisez **Contrôle non planifié**.

![Planning des contrôles](images/01-planning.png)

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

Le serveur calcule le nombre d'unités à contrôler, Ac et Re. Vous n'avez rien à calculer. Prélevez les unités dans tout le lot, puis appuyez sur **Commencer l'unité 01**. L'identification des unités par numéro de série est facultative.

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

**Attention.** Une déclaration soumise ne peut plus être corrigée par son auteur. En cas d'erreur, prévenez le responsable qualité. Des photos peuvent être ajoutées plus tard, mais jamais retirées.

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
3. Faites sur le terrain ce qui est nécessaire : tri, reprise, isolement.
4. Appuyez sur **Libérer le lot**, écrivez le motif et cochez la confirmation du confinement.

![Lot bloqué](images/08-lot-bloque.png)

![Libération du lot](images/09-liberation.png)

La libération est enregistrée avec votre nom et reste dans l'historique du lot. Un lot libéré après un rejet peut être contrôlé à nouveau.

## 6. Consulter

| Rôle | Accès aujourd'hui |
|---|---|
| Auditeur | Contrôles, défauts, lots et tableau de bord, sans rien modifier. Peut exporter les défauts en CSV. |
| Administrateur | Tableau de bord. Les comptes, les PIN et les paramètres se gèrent dans l'administration technique. |
| Responsable d'action | Tableau de bord seulement. Ses actions arriveront avec les CAPA. |

Le responsable qualité et le chef de production peuvent aussi exporter les défauts avec **Exporter en CSV**.

## Pas encore disponible

Ces fonctions apparaissent parfois à l'écran, grisées ou marquées « Version ultérieure » : ouverture d'un RNC et décision sur le lot, CAPA et « Mes actions », notifications, rapports PDF et Excel, création des plans de contrôle dans l'application, travail hors ligne. Ce guide sera complété quand elles fonctionneront.

const {
  withAndroidManifest,
} = require("@expo/config-plugins");

module.exports = function withAppLinks(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;

    const mainActivity =
      manifest.application[0].activity.find(
        (activity) =>
          activity.$["android:name"] === ".MainActivity"
      );

    if (!mainActivity) {
      return config;
    }

    const intentFilter = {
      $: {
        "android:autoVerify": "true",
      },
      action: [
        {
          $: {
            "android:name": "android.intent.action.VIEW",
          },
        },
      ],
      category: [
        {
          $: {
            "android:name": "android.intent.category.DEFAULT",
          },
        },
        {
          $: {
            "android:name": "android.intent.category.BROWSABLE",
          },
        },
      ],
      data: [
        {
          $: {
            "android:scheme": "https",
            "android:host": "ogs.codes",
          },
        },
      ],
    };

    mainActivity["intent-filter"] =
      mainActivity["intent-filter"] || [];

    const exists = mainActivity["intent-filter"].some((filter) => {
      return (
        filter.data &&
        filter.data.some(
          (d) => d.$["android:host"] === "ogs.codes"
        )
      );
    });

    if (!exists) {
      mainActivity["intent-filter"].push(intentFilter);
    }

    return config;
  });
};
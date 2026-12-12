(ns collect-earth-online.server
  (:require [triangulum.config :refer [get-config]]
            [triangulum.server :as server]))

(def ^:private handler-keys
  [:triangulum.server/handler
   :triangulum.handler/not-found-handler
   :triangulum.handler/redirect-handler
   :triangulum.handler/route-authenticator])

(defn- configured-symbols []
  (->> (concat (map get-config handler-keys)
               (get-config :triangulum.handler/routing-tables))
       (filter qualified-symbol?)))

(defn- preload! []
  (doseq [sym (configured-symbols)]
    (when-not (requiring-resolve sym)
      (throw (ex-info (str "Unable to resolve " sym) {:symbol sym})))))

(defn -main
  "Loads every configured handler and route namespace on the main thread, then starts triangulum."
  [& args]
  (when (= "start" (first args))
    (preload!))
  (apply server/-main args))

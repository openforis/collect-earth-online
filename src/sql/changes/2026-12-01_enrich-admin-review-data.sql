ALTER TABLE user_plots
ADD COLUMN review_time timestamp DEFAULT null,
ADD COLUMN review_user_rid integer DEFAULT null;
